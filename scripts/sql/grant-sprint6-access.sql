-- Review-only psql template. Apply by an authorized owner AFTER effective grants
-- have been inspected. This never creates/resets roles or changes credentials.
-- psql --set=ON_ERROR_STOP=1 --set=target_schema=public
--      --set=runtime_role=ROLE --set=snapshot_role=ROLE -f this-file.sql
-- Connection comes from the private operating environment, never from this file.
\set ON_ERROR_STOP on
BEGIN;
GRANT USAGE ON SCHEMA :"target_schema" TO :"runtime_role", :"snapshot_role";
GRANT SELECT, INSERT, UPDATE ON :"target_schema".watch_sessions TO :"runtime_role";
GRANT INSERT ON :"target_schema".audit_logs TO :"runtime_role";
REVOKE UPDATE, DELETE, TRUNCATE ON :"target_schema".audit_logs FROM :"runtime_role";
GRANT SELECT ON :"target_schema".courses, :"target_schema".enrollments,
    :"target_schema".modules, :"target_schema".lessons, :"target_schema".submissions,
    :"target_schema".quizzes, :"target_schema".questions, :"target_schema".answers,
    :"target_schema".lesson_progress, :"target_schema".video_assets,
    :"target_schema".watch_sessions TO :"snapshot_role";
GRANT SELECT, INSERT ON :"target_schema".analytics_snapshots TO :"snapshot_role";
REVOKE UPDATE, DELETE, TRUNCATE ON :"target_schema".analytics_snapshots FROM :"snapshot_role";
-- #139 SELECT FOR SHARE requires UPDATE on at least one course column.
-- Deliberate tradeoff for a trusted operator: this also permits changing course id.
-- Do not issue this role/connection to browser clients. Quan must review it.
GRANT UPDATE (id) ON :"target_schema".courses TO :"snapshot_role";
-- Direct REVOKE does not remove grants inherited through PUBLIC/membership or
-- ownership. Run the effective privilege preflight; stop if it still fails.
COMMIT;
