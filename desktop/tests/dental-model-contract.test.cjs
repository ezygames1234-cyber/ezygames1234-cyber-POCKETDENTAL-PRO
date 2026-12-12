const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { test } = require("node:test");

const modelPath = path.resolve(__dirname, "../../web/public/models/teeth.glb");

function readGlbJson(filePath) {
  const bytes = fs.readFileSync(filePath);
  assert.equal(bytes.toString("ascii", 0, 4), "glTF", "Expected a binary glTF model");
  assert.equal(bytes.readUInt32LE(4), 2, "Expected glTF 2.0");
  const jsonLength = bytes.readUInt32LE(12);
  assert.ok(jsonLength > 0 && 20 + jsonLength <= bytes.length, "Expected a valid JSON chunk");
  return JSON.parse(bytes.toString("utf8", 20, 20 + jsonLength));
}

function structureForFdi(code) {
  if (!/^[1-4][1-8]$/.test(code)) return null;
  const quadrant = Number(code[0]);
  const position = Number(code[1]);
  if (position === 8) return null;
  const arch = quadrant <= 2 ? "upper" : "lower";
  const side = quadrant === 1 || quadrant === 4 ? "right" : "left";
  const kind = [
    "central-incisor",
    "lateral-incisor",
    "canine",
    "first-premolar",
    "second-premolar",
    "first-molar",
    "second-molar",
  ][position - 1];
  return `${arch}-${side}-${kind}`;
}

test("3D dental model contains a separately highlightable mesh for every supported permanent FDI tooth", () => {
  const gltf = readGlbJson(modelPath);
  const nodes = gltf.nodes || [];
  const ids = new Set(nodes.map((node) => node.extras?.structureId || node.name).filter(Boolean));
  const supported = [];

  for (let quadrant = 1; quadrant <= 4; quadrant += 1) {
    for (let position = 1; position <= 7; position += 1) {
      const fdi = `${quadrant}${position}`;
      const structureId = structureForFdi(fdi);
      assert.ok(structureId, `FDI ${fdi} should map to a model structure`);
      assert.ok(ids.has(structureId), `Model is missing the mesh for FDI ${fdi}: ${structureId}`);
      const matches = nodes.filter((node) => (node.extras?.structureId || node.name) === structureId);
      assert.equal(matches.length, 1, `FDI ${fdi} must map to exactly one model node`);
      assert.notEqual(matches[0].mesh, undefined, `FDI ${fdi} node must reference a mesh`);
      supported.push(fdi);
    }
  }

  assert.equal(supported.length, 28);
  for (let quadrant = 1; quadrant <= 4; quadrant += 1) {
    assert.equal(structureForFdi(`${quadrant}8`), null, "Third molars are explicitly unsupported by this asset");
  }
  assert.equal(structureForFdi("51"), null, "Primary teeth are explicitly unsupported by this asset");
  assert.equal(structureForFdi("85"), null, "Primary teeth are explicitly unsupported by this asset");
});

test("redistributed 3D anatomy model retains its required source attribution and share-alike licence", () => {
  const attributionPath = path.resolve(__dirname, "../../web/public/models/ATTRIBUTION.md");
  assert.ok(fs.existsSync(attributionPath), "Model attribution file must ship with the public model");
  const attribution = fs.readFileSync(attributionPath, "utf8");
  for (const required of [
    "BodyParts3D",
    "Database Center for Life Science",
    "CC BY-SA 2.1 Japan",
    "https://creativecommons.org/licenses/by-sa/2.1/jp/deed.en",
    "https://github.com/olivercase/body_parts_3d_api",
    "fd527e6f4daf732fd814314d9257df5877b844bc",
    "OrganUI",
    "does not include third molars",
    "primary/baby teeth",
    "not a diagnostic or treatment-planning tool",
  ]) {
    assert.ok(attribution.includes(required), `Model attribution must retain: ${required}`);
  }
});
