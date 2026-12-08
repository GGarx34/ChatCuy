const fs = require("fs");
const j = JSON.parse(fs.readFileSync("tmp-mint-out.json", "utf8"));
fs.writeFileSync("tmp-token.txt", j.token + "\n");
console.log("ok");
