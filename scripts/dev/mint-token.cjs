const { createSigner } = require("/app/node_modules/fast-jwt");
const { Client } = require("/app/node_modules/pg");

(async () => {
  const admin = new Client({
    host: "postgres", port: 5432, database: "chatcuy",
    user: "chatcuy_admin", password: process.env.PGPASSWORD
  });
  await admin.connect();
  const row = await admin.query(
    "SELECT id, email, is_platform_admin FROM public.app_users WHERE email = $1",
    [process.env.MINT_EMAIL || "garxengineer@gmail.com"]
  );
  if (!row.rows[0]) { console.log("NO_USER"); await admin.end(); return; }
  const u = row.rows[0];
  const sign = createSigner({ key: process.env.JWT_SECRET, expiresIn: 3600000 });
  console.log(JSON.stringify({ email: u.email, token: sign({ sub: u.id, is_platform_admin: u.is_platform_admin === true }) }));
  await admin.end();
})().catch(e => { console.error(e); process.exit(1); });
