const http = require("http");

const req = http.request(
  {
    hostname: "127.0.0.1",
    port: Number(process.env.ROUTER_PORT ?? 20229),
    path: "/v1/models",
    method: "GET",
    headers: {
      Authorization: `Bearer d17a95a3998616a7861a3b3e0a648b0dc6abdf2309a6135c`,
    },
  },
  (res) => {
    let data = "";
    res.on("data", (c) => (data += c));
    res.on("end", () => console.log("Status:", res.statusCode, "Body:", data));
  }
);
req.end();
