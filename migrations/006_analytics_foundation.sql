-- #40, coordinated with Backend #139. Upgrade 001-005; never rewrite history.
-- Run as schema owner after read-only preflight and review, not as runtime.
BEGIN;
LOCK TABLE watch_sessions, analytics_snapshots, audit_logs IN ACCESS EXCLUSIVE MODE;

-- S6_PREFLIGHT_BEGIN
-- This block is also executed by the read-only preflight command.
DO $preflight$
DECLARE
    target_schema text := current_schema();
    relation oid;
    column_info record;
    item record;
    definition text;
    has_counter boolean;
    has_tracking boolean;
BEGIN
    IF target_schema IS NULL OR target_schema LIKE 'pg\_%' ESCAPE '\' THEN
        RAISE EXCEPTION 'S6_SCHEMA_MISMATCH: select an application schema';
    END IF;
    FOR item IN SELECT * FROM (VALUES
        ('watch_sessions'), ('analytics_snapshots'), ('audit_logs')
    ) AS required(table_name) LOOP
        relation := to_regclass(format('%I.%I', target_schema, item.table_name));
        IF relation IS NULL OR relation <> to_regclass(item.table_name) OR
           NOT EXISTS (SELECT 1 FROM pg_class WHERE oid=relation AND relkind='r') THEN
            RAISE EXCEPTION 'S6_SCHEMA_MISMATCH: table %', item.table_name;
        END IF;
    END LOOP;
    FOR item IN SELECT * FROM (VALUES
        ('watch_sessions','id','uuid',true),
        ('watch_sessions','student_id','uuid',true),
        ('watch_sessions','video_id','uuid',true),
        ('watch_sessions','started_at','timestamp without time zone',true),
        ('watch_sessions','ended_at','timestamp without time zone',false),
        ('watch_sessions','max_position','integer',true),
        ('analytics_snapshots','id','uuid',true),
        ('analytics_snapshots','course_id','uuid',true),
        ('analytics_snapshots','metric_type','character varying(100)',true),
        ('analytics_snapshots','period_start','timestamp without time zone',true),
        ('analytics_snapshots','period_end','timestamp without time zone',true),
        ('audit_logs','id','uuid',true),
        ('audit_logs','actor_id','uuid',true),
        ('audit_logs','action','character varying(100)',true),
        ('audit_logs','resource_type','character varying(100)',true),
        ('audit_logs','resource_id','uuid',true),
        ('audit_logs','created_at','timestamp without time zone',true)
    ) AS required(table_name,column_name,type_name,not_null) LOOP
        SELECT format_type(a.atttypid,a.atttypmod) AS type_name,a.attnotnull
        INTO column_info FROM pg_attribute a
        WHERE a.attrelid=to_regclass(format('%I.%I',target_schema,item.table_name))
          AND a.attname=item.column_name AND a.attnum>0 AND NOT a.attisdropped;
        IF NOT FOUND OR column_info.type_name<>item.type_name OR column_info.attnotnull<>item.not_null THEN
            RAISE EXCEPTION 'S6_SCHEMA_MISMATCH: %.%',item.table_name,item.column_name;
        END IF;
    END LOOP;
    SELECT format_type(a.atttypid,a.atttypmod) AS type_name INTO column_info
    FROM pg_attribute a WHERE a.attrelid='analytics_snapshots'::regclass
      AND a.attname='metric_value' AND a.attnum>0 AND NOT a.attisdropped;
    IF NOT FOUND OR column_info.type_name NOT IN ('numeric(10,2)','numeric(20,2)') THEN
        RAISE EXCEPTION 'S6_SCHEMA_MISMATCH: analytics_snapshots.metric_value';
    END IF;
    FOR item IN SELECT * FROM (VALUES
        ('watch_sessions','session_watch_seconds','numeric(12,2)'),
        ('watch_sessions','tracking_started_at','timestamp with time zone'),
        ('analytics_snapshots','created_at','timestamp with time zone')
    ) AS optional(table_name,column_name,type_name) LOOP
        SELECT format_type(a.atttypid,a.atttypmod) AS type_name,a.attnotnull,
               pg_get_expr(d.adbin,d.adrelid) AS default_expression
        INTO column_info FROM pg_attribute a LEFT JOIN pg_attrdef d
          ON d.adrelid=a.attrelid AND d.adnum=a.attnum
        WHERE a.attrelid=to_regclass(format('%I.%I',target_schema,item.table_name))
          AND a.attname=item.column_name AND a.attnum>0 AND NOT a.attisdropped;
        IF FOUND AND (column_info.type_name<>item.type_name OR column_info.attnotnull OR
            (column_info.default_expression IS NOT NULL AND
             NOT (item.table_name='analytics_snapshots' AND item.column_name='created_at'
                  AND column_info.default_expression='clock_timestamp()'))) THEN
            RAISE EXCEPTION 'S6_SCHEMA_MISMATCH: %.%',item.table_name,item.column_name;
        END IF;
    END LOOP;
    -- Preserve the existing relationship/delete policy, including audit retention.
    FOR item IN SELECT * FROM (VALUES
        ('watch_sessions','student_id','users','c'),
        ('watch_sessions','video_id','video_assets','c'),
        ('analytics_snapshots','course_id','courses','c'),
        ('audit_logs','actor_id','users','r')
    ) AS expected(table_name,column_name,parent_table,delete_action) LOOP
        IF NOT EXISTS (SELECT 1 FROM pg_constraint c
            WHERE c.contype='f' AND c.convalidated
              AND c.conrelid=to_regclass(format('%I.%I',target_schema,item.table_name))
              AND c.confrelid=to_regclass(format('%I.%I',target_schema,item.parent_table))
              AND c.conkey=ARRAY[(SELECT attnum FROM pg_attribute WHERE
                  attrelid=c.conrelid AND attname=item.column_name)]
              AND c.confkey=ARRAY[(SELECT attnum FROM pg_attribute WHERE
                  attrelid=c.confrelid AND attname='id')]
              AND c.confdeltype::text=item.delete_action) THEN
            RAISE EXCEPTION 'S6_SCHEMA_MISMATCH: foreign key %.%',item.table_name,item.column_name;
        END IF;
    END LOOP;
    IF EXISTS (SELECT 1 FROM pg_constraint c WHERE c.contype='f'
        AND c.conrelid='audit_logs'::regclass AND
        (SELECT attnum FROM pg_attribute WHERE attrelid=c.conrelid AND attname='resource_id')=ANY(c.conkey)) THEN
        RAISE EXCEPTION 'S6_SCHEMA_MISMATCH: audit resource must survive course deletion';
    END IF;
    -- IF NOT EXISTS alone would silently accept a wrong/invalid same-named index.
    relation := to_regclass(format('%I.uq_analytics_snapshot_period',target_schema));
    IF relation IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM pg_index i JOIN pg_class r ON r.oid=i.indexrelid
        JOIN pg_am am ON am.oid=r.relam
        WHERE i.indexrelid=relation AND i.indrelid='analytics_snapshots'::regclass
          AND i.indisunique AND i.indisvalid AND i.indisready AND i.indimmediate
          AND i.indpred IS NULL AND i.indexprs IS NULL
          AND i.indnkeyatts=4 AND i.indnatts=4 AND am.amname='btree'
          AND (SELECT array_agg(a.attname ORDER BY k.ordinality)
               FROM unnest(i.indkey) WITH ORDINALITY k(attnum,ordinality)
               JOIN pg_attribute a ON a.attrelid=i.indrelid AND a.attnum=k.attnum)
              =ARRAY['course_id','metric_type','period_start','period_end']::name[]
    ) THEN RAISE EXCEPTION 'S6_SCHEMA_MISMATCH: uq_analytics_snapshot_period'; END IF;
    FOR item IN SELECT * FROM (VALUES
        ('analytics_snapshots','chk_snapshot_period','period_end>period_start'),
        ('watch_sessions','chk_watch_seconds','session_watch_seconds>=0'),
        ('watch_sessions','chk_watch_seconds_bound','session_watch_seconds<=1000000000')
    ) AS expected(table_name,constraint_name,expression) LOOP
        SELECT regexp_replace(pg_get_expr(c.conbin,c.conrelid),'[[:space:]()]','','g')
        INTO definition FROM pg_constraint c
        WHERE c.conrelid=to_regclass(format('%I.%I',target_schema,item.table_name))
          AND c.conname=item.constraint_name AND c.contype='c' AND c.convalidated;
        IF EXISTS (SELECT 1 FROM pg_constraint c
            WHERE c.conrelid=to_regclass(format('%I.%I',target_schema,item.table_name))
              AND c.conname=item.constraint_name) AND
           (definition IS NULL OR definition NOT IN (item.expression,item.expression||'::numeric')) THEN
            RAISE EXCEPTION 'S6_SCHEMA_MISMATCH: %',item.constraint_name;
        END IF;
    END LOOP;
    IF EXISTS (SELECT 1 FROM analytics_snapshots GROUP BY course_id,metric_type,period_start,period_end HAVING count(*)>1) THEN
        RAISE EXCEPTION 'S6_DUPLICATE_SNAPSHOT: manual review required';
    END IF;
    IF EXISTS (SELECT 1 FROM analytics_snapshots WHERE period_end<=period_start) THEN
        RAISE EXCEPTION 'S6_INVALID_PERIOD: manual review required';
    END IF;
    IF EXISTS (SELECT 1 FROM analytics_snapshots WHERE metric_value IS NOT NULL AND
        (metric_value::text IN ('NaN','Infinity','-Infinity') OR abs(metric_value)>=1e18)) THEN
        RAISE EXCEPTION 'S6_INVALID_METRIC: manual review required';
    END IF;
    SELECT EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid='watch_sessions'::regclass
        AND attname='session_watch_seconds' AND attnum>0 AND NOT attisdropped),
           EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid='watch_sessions'::regclass
        AND attname='tracking_started_at' AND attnum>0 AND NOT attisdropped)
    INTO has_counter,has_tracking;
    IF has_counter THEN
        EXECUTE 'SELECT EXISTS (SELECT 1 FROM watch_sessions WHERE session_watch_seconds IS NOT NULL
                 AND NOT (session_watch_seconds BETWEEN 0 AND 1000000000))' INTO column_info;
        IF column_info.exists THEN RAISE EXCEPTION 'S6_INVALID_COUNTER: manual review required'; END IF;
    END IF;
    IF has_counter AND has_tracking THEN
        EXECUTE 'SELECT EXISTS (SELECT 1 FROM watch_sessions WHERE
            (session_watch_seconds IS NULL) <> (tracking_started_at IS NULL))' INTO column_info;
        IF column_info.exists THEN RAISE EXCEPTION 'S6_PARTIAL_TRACKING: manual review required'; END IF;
    ELSIF has_counter THEN
        EXECUTE 'SELECT EXISTS (SELECT 1 FROM watch_sessions WHERE session_watch_seconds IS NOT NULL)' INTO column_info;
        IF column_info.exists THEN RAISE EXCEPTION 'S6_PARTIAL_TRACKING: manual review required'; END IF;
    ELSIF has_tracking THEN
        EXECUTE 'SELECT EXISTS (SELECT 1 FROM watch_sessions WHERE tracking_started_at IS NOT NULL)' INTO column_info;
        IF column_info.exists THEN RAISE EXCEPTION 'S6_PARTIAL_TRACKING: manual review required'; END IF;
    END IF;
END
$preflight$;
-- S6_PREFLIGHT_END

ALTER TABLE watch_sessions ADD COLUMN IF NOT EXISTS session_watch_seconds NUMERIC(12,2);
ALTER TABLE watch_sessions ADD COLUMN IF NOT EXISTS tracking_started_at TIMESTAMPTZ;
ALTER TABLE analytics_snapshots ALTER COLUMN metric_value DROP NOT NULL;
ALTER TABLE analytics_snapshots ALTER COLUMN metric_value TYPE NUMERIC(20,2);
-- ADD first without DEFAULT: old unknown capture times remain NULL.
ALTER TABLE analytics_snapshots ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ;
ALTER TABLE analytics_snapshots ALTER COLUMN created_at SET DEFAULT clock_timestamp();
CREATE UNIQUE INDEX IF NOT EXISTS uq_analytics_snapshot_period
    ON analytics_snapshots(course_id,metric_type,period_start,period_end);
DO $constraints$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='chk_snapshot_period' AND conrelid='analytics_snapshots'::regclass) THEN
        ALTER TABLE analytics_snapshots ADD CONSTRAINT chk_snapshot_period CHECK(period_end>period_start);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='chk_watch_seconds' AND conrelid='watch_sessions'::regclass) THEN
        ALTER TABLE watch_sessions ADD CONSTRAINT chk_watch_seconds CHECK(session_watch_seconds>=0);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='chk_watch_seconds_bound' AND conrelid='watch_sessions'::regclass) THEN
        ALTER TABLE watch_sessions ADD CONSTRAINT chk_watch_seconds_bound CHECK(session_watch_seconds<=1000000000);
    END IF;
END
$constraints$;
COMMIT;
