const {createHash}=require('node:crypto'),assert=require('node:assert/strict');
const quote=s=>'"'+s.replaceAll('"','""')+'"';
const digest=s=>createHash('sha256').update(s).digest('hex');
// PG14 pg_dump reparses these two equivalent representations of this ONE
// constraint. Every other definition and validation/deferrability flag stays exact.
const questionDefinitions=[
  "CHECK (((type)::text = ANY ((ARRAY['single'::character varying, 'multiple'::character varying])::text[])))",
  "CHECK (((type)::text = ANY (ARRAY[('single'::character varying)::text, ('multiple'::character varying)::text])))"
];
const normalizedConstraints=rows=>rows.map(r=>r.relname==='questions'&&r.conname==='chk_question_type'&&questionDefinitions.includes(r.definition)
  ?{...r,definition:'CHECK type in single/multiple (known PG14 deparse equivalence)'}:r);

const roleColumns='rolname,rolsuper,rolinherit,rolcreaterole,rolcreatedb,rolcanlogin,rolreplication,rolbypassrls,rolconnlimit,rolvaliduntil,rolconfig';
  async function inventory(pool,roles,snapshot) {
    const client=await pool.connect();
    try {
      await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
      if(snapshot){assert.match(snapshot,/^[0-9A-Fa-f-]+$/);await client.query("SET TRANSACTION SNAPSHOT '"+snapshot+"'");}
      const tables=(await client.query('SELECT tablename FROM pg_tables WHERE schemaname=current_schema() ORDER BY tablename')).rows;
      assert.equal(tables.length,16);
      const data=[];
      for(const {tablename} of tables) {
        const rows=(await client.query(`SELECT to_jsonb(t)::text AS row FROM ${quote(tablename)} t ORDER BY to_jsonb(t)::text`)).rows;
        data.push({table:tablename,count:rows.length,sha256:digest(JSON.stringify(rows))});
      }
      const objects=(await client.query(`SELECT c.relname,c.relkind,pg_get_userbyid(c.relowner) AS owner
        FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname=current_schema() ORDER BY c.relname`)).rows;
      const schemaOwner=(await client.query('SELECT pg_get_userbyid(nspowner) AS owner FROM pg_namespace WHERE nspname=current_schema()')).rows[0].owner;
      const tableAcl=(await client.query(`SELECT c.relname,CASE WHEN a.grantee=0 THEN 'PUBLIC' ELSE pg_get_userbyid(a.grantee) END AS grantee,
        pg_get_userbyid(a.grantor) AS grantor,a.privilege_type,a.is_grantable FROM pg_class c
        JOIN pg_namespace n ON n.oid=c.relnamespace CROSS JOIN LATERAL aclexplode(COALESCE(c.relacl,acldefault('r',c.relowner))) a
        WHERE n.nspname=current_schema() AND c.relkind='r' ORDER BY 1,2,3,4,5`)).rows;
      const columnAcl=(await client.query(`SELECT c.relname,p.attname,CASE WHEN a.grantee=0 THEN 'PUBLIC' ELSE pg_get_userbyid(a.grantee) END AS grantee,
        pg_get_userbyid(a.grantor) AS grantor,a.privilege_type,a.is_grantable FROM pg_class c
        JOIN pg_namespace n ON n.oid=c.relnamespace JOIN pg_attribute p ON p.attrelid=c.oid
        CROSS JOIN LATERAL aclexplode(p.attacl) a WHERE n.nspname=current_schema() AND p.attnum>0 AND NOT p.attisdropped ORDER BY 1,2,3,4,5,6`)).rows;
      const schemaAcl=(await client.query(`SELECT CASE WHEN a.grantee=0 THEN 'PUBLIC' ELSE pg_get_userbyid(a.grantee) END AS grantee,
        pg_get_userbyid(a.grantor) AS grantor,a.privilege_type,a.is_grantable FROM pg_namespace n
        CROSS JOIN LATERAL aclexplode(COALESCE(n.nspacl,acldefault('n',n.nspowner))) a WHERE n.nspname=current_schema() ORDER BY 1,2,3,4`)).rows;
      const roleAttributes=(await client.query(`SELECT ${roleColumns} FROM pg_roles WHERE rolname=ANY($1) ORDER BY rolname`,[roles])).rows;
      const memberships=(await client.query(`SELECT pg_get_userbyid(roleid) AS role,pg_get_userbyid(member) AS member,admin_option FROM pg_auth_members
        WHERE pg_get_userbyid(roleid)=ANY($1) OR pg_get_userbyid(member)=ANY($1) ORDER BY 1,2`,[roles])).rows;
      const defaults=(await client.query(`SELECT pg_get_userbyid(d.defaclrole) AS role,d.defaclobjtype,d.defaclacl::text FROM pg_default_acl d
        JOIN pg_namespace n ON n.oid=d.defaclnamespace WHERE n.nspname=current_schema() ORDER BY 1,2,3`)).rows;
      const indexes=(await client.query('SELECT indexname,indexdef FROM pg_indexes WHERE schemaname=current_schema() ORDER BY indexname')).rows;
      const constraints=(await client.query(`SELECT c.relname,p.conname,p.contype,p.convalidated,p.condeferrable,p.condeferred,pg_get_constraintdef(p.oid) AS definition FROM pg_constraint p
        JOIN pg_class c ON c.oid=p.conrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname=current_schema() ORDER BY 1,2`)).rows;
      const columns=(await client.query(`SELECT c.relname,a.attname,format_type(a.atttypid,a.atttypmod) AS type,a.attnotnull,a.attidentity,a.attgenerated,
        pg_get_expr(d.adbin,d.adrelid) AS default_value FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
        JOIN pg_attribute a ON a.attrelid=c.oid LEFT JOIN pg_attrdef d ON d.adrelid=a.attrelid AND d.adnum=a.attnum
        WHERE n.nspname=current_schema() AND c.relkind='r' AND a.attnum>0 AND NOT a.attisdropped ORDER BY c.relname,a.attnum`)).rows;
      await client.query('ROLLBACK');return {data,objects,schemaOwner,tableAcl,columnAcl,schemaAcl,roleAttributes,memberships,defaults,indexes,constraints,columns};
    } finally {await client.query('ROLLBACK');client.release();}
  }
module.exports={inventory,normalizedConstraints};
