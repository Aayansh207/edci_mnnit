import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { PDFDocument } from "pdf-lib";

test("Cloudinary SDK sends authenticated, immutable raw assets and signs private reads", async t => {
  const requests = [];
  const assets = new Map();
  const server = createServer(async (req, res) => {
    const url = new URL(req.url, "http://localhost");
    const parts = [];
    for await (const chunk of req) parts.push(chunk);
    const params = req.method === "GET" ? url.searchParams :
      await new Response(Buffer.concat(parts), { headers: { "content-type": req.headers["content-type"] } }).formData();
    const key = params.get("public_id");
    requests.push({ path: url.pathname, params });
    res.setHeader("Content-Type", "application/json");
    if (url.pathname.endsWith("/upload")) {
      const existing = assets.has(key);
      const file = params.get("file");
      assert.ok(file instanceof Blob);
      if (!existing) assets.set(key, Buffer.from(await file.arrayBuffer()));
      res.end(JSON.stringify({ public_id: key, resource_type: "raw", type: "authenticated",
        existing, bytes: assets.get(key).length }));
    } else if (url.pathname.endsWith("/destroy")) {
      res.end(JSON.stringify({ result: assets.delete(key) ? "ok" : "not found" }));
    } else if (assets.has(key)) {
      res.setHeader("Content-Type", "application/octet-stream");
      res.end(assets.get(key));
    } else {
      res.writeHead(404).end();
    }
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const prefix = "http://127.0.0.1:" + address.port;
  // Cloudinary reads upload_prefix when the SDK is loaded. No provider account is used.
  Object.assign(process.env, {
    CLOUDINARY_URL: "cloudinary://fixture:fixture@fixture?upload_prefix=" + encodeURIComponent(prefix),
    CLOUDINARY_CLOUD_NAME: "fixture", CLOUDINARY_API_KEY: "fixture", CLOUDINARY_API_SECRET: "fixture",
    STORAGE_SIGNED_URL_SECRET: "x".repeat(32), STORAGE_DRIVER: "cloudinary",
  });
  const { putObject, getObject, deleteStoredObject, createSignedUploadUrl } = await import("../src/lib/storage.js");
  const key = "resumes/fixture/file.pdf";
  const pdf = await PDFDocument.create();
  pdf.addPage();
  const data = Buffer.from(await pdf.save());
  await putObject(key, data);
  await assert.rejects(putObject(key, data), { statusCode: 409 });
  assert.deepEqual(await getObject(key, "application/pdf", data.length), data);
  await deleteStoredObject(key);
  await deleteStoredObject(key);
  await assert.rejects(getObject(key, "application/pdf", data.length), { statusCode: 404 });
  assert.deepEqual(requests.map(r => r.path.split("/").pop()), ["upload", "upload", "download", "destroy", "destroy", "download"]);
  for (const { path, params } of requests) {
    assert.ok(path.startsWith("/v1_1/fixture/raw/"));
    assert.equal(params.get("type"), "authenticated");
    assert.equal(params.get("public_id"), key);
    assert.ok(params.get("signature"));
    assert.equal(params.get("api_secret"), null);
    if (path.endsWith("/upload")) assert.equal(params.get("overwrite"), "0");
    if (path.endsWith("/download")) assert.ok(Number(params.get("expires_at")) > Date.now() / 1000);
  }
  delete process.env.CLOUDINARY_API_SECRET;
  await assert.rejects(createSignedUploadUrl("test"), { statusCode: 503 });
});
