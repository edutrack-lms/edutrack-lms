'use strict';

// Separate postcheck: the operator/inventory bytes used in the timed run stay unchanged.
// LEFT JOIN namespace keeps global rows (namespace OID zero). LEFT JOIN acl entries
// also keeps empty global ACL overrides, rather than dropping them as zero rows.
const sql = `SELECT
  CASE WHEN d.defaclnamespace=0 THEN 'GLOBAL' ELSE 'SCHEMA' END AS scope,
  d.defaclnamespace=0 AS namespace_zero,
  CASE WHEN d.defaclnamespace=0 THEN NULL ELSE n.nspname END AS schema,
  pg_get_userbyid(d.defaclrole) AS owner_role,d.defaclobjtype::text AS object_type,
  cardinality(d.defaclacl)=0 AS acl_empty,
  CASE WHEN a.grantee IS NULL THEN NULL WHEN a.grantee=0 THEN 'PUBLIC'
       ELSE pg_get_userbyid(a.grantee) END AS grantee,
  CASE WHEN a.grantor IS NULL THEN NULL ELSE pg_get_userbyid(a.grantor) END AS grantor,
  a.privilege_type,a.is_grantable
  FROM pg_default_acl d
  LEFT JOIN pg_namespace n ON n.oid=d.defaclnamespace
  LEFT JOIN LATERAL aclexplode(d.defaclacl) a ON true
  WHERE d.defaclnamespace=0 OR n.nspname=$1
  ORDER BY scope,schema NULLS FIRST,owner_role,object_type,grantee NULLS FIRST,
           grantor NULLS FIRST,privilege_type NULLS FIRST,is_grantable NULLS FIRST`;

async function collectDefaultAcl(client, schema = 'public') {
  if (schema !== 'public') throw new Error('POSTCHECK_PUBLIC_SCHEMA_REQUIRED');
  return (await client.query(sql, [schema])).rows;
}

module.exports = { collectDefaultAcl, sql };
