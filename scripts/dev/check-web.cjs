const http = require("http");

const port = Number(process.env.WEB_PORT ?? 4080);

http.get(`http://127.0.0.1:${port}/`, (res) => {
  console.log("Web status:", res.statusCode);
});
