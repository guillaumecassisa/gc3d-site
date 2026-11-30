/**
 * Analyse géométrique indicative des modèles 3D (code pur, utilisable côté
 * serveur et navigateur).
 *
 * Important : le volume géométrique n'est PAS la consommation de matière réelle
 * (remplissage, parois, supports et paramètres de tranchage la déterminent).
 * Il sert d'indicateur pour l'atelier, jamais de prix automatique.
 */

export type ModelFormat = "stl" | "obj" | "3mf";

export const MODEL_EXTENSIONS: Record<ModelFormat, string> = { stl: ".stl", obj: ".obj", "3mf": ".3mf" };

export type MeshAnalysis = {
  triangles: number;
  /** Dimensions de la boîte englobante, en mm (unité supposée du fichier). */
  sizeMm: { x: number; y: number; z: number };
  /** Volume du maillage en mm³ (exact si le maillage est fermé). */
  volumeMm3: number;
  surfaceMm2: number;
};

export function formatFromName(name: string): ModelFormat | null {
  const ext = name.toLowerCase().split(".").pop();
  return ext === "stl" || ext === "obj" || ext === "3mf" ? ext : null;
}

/** Vérifie la signature réelle du fichier (et non son extension). */
export function sniffModelFormat(bytes: Uint8Array): ModelFormat | null {
  if (bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04)
    return "3mf";
  if (isBinaryStl(bytes)) return "stl";
  const head = new TextDecoder("utf-8", { fatal: false }).decode(bytes.subarray(0, Math.min(bytes.length, 4096)));
  if (
    /^\s*solid\b/i.test(head) &&
    /facet\s+normal|endsolid/i.test(new TextDecoder().decode(bytes.subarray(0, Math.min(bytes.length, 65536))))
  )
    return "stl";
  if (/^\s*(#.*\n\s*)*(v|vn|vt|o|g|mtllib)\s/m.test(head) && !head.includes("\u0000")) return "obj";
  return null;
}

function isBinaryStl(bytes: Uint8Array): boolean {
  if (bytes.length < 84) return false;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const count = view.getUint32(80, true);
  return 84 + count * 50 === bytes.length;
}

/** Extrait les sommets des triangles d'un STL binaire ou ASCII (en mm). */
export function parseStl(bytes: Uint8Array): Float32Array {
  if (isBinaryStl(bytes)) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const count = view.getUint32(80, true);
    const out = new Float32Array(count * 9);
    for (let i = 0; i < count; i++) {
      const base = 84 + i * 50 + 12; // saute la normale
      for (let j = 0; j < 9; j++) out[i * 9 + j] = view.getFloat32(base + j * 4, true);
    }
    return out;
  }
  const text = new TextDecoder().decode(bytes);
  const values: number[] = [];
  const re = /vertex\s+([-+\d.eE]+)\s+([-+\d.eE]+)\s+([-+\d.eE]+)/g;
  for (let m = re.exec(text); m; m = re.exec(text)) values.push(Number(m[1]), Number(m[2]), Number(m[3]));
  if (values.length === 0 || values.length % 9 !== 0) throw new Error("STL ASCII invalide");
  return Float32Array.from(values);
}

/** Analyse une liste de triangles (9 valeurs par triangle). */
export function analyzeTriangles(positions: ArrayLike<number>): MeshAnalysis {
  const n = Math.floor(positions.length / 9);
  if (n === 0) throw new Error("Le modèle ne contient aucun triangle");
  let minX = Infinity,
    minY = Infinity,
    minZ = Infinity;
  let maxX = -Infinity,
    maxY = -Infinity,
    maxZ = -Infinity;
  let volume = 0;
  let surface = 0;
  for (let i = 0; i < n; i++) {
    const o = i * 9;
    const ax = positions[o],
      ay = positions[o + 1],
      az = positions[o + 2];
    const bx = positions[o + 3],
      by = positions[o + 4],
      bz = positions[o + 5];
    const cx = positions[o + 6],
      cy = positions[o + 7],
      cz = positions[o + 8];
    for (const [x, y, z] of [
      [ax, ay, az],
      [bx, by, bz],
      [cx, cy, cz],
    ] as const) {
      if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) throw new Error("Coordonnées invalides");
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      if (z < minZ) minZ = z;
      if (z > maxZ) maxZ = z;
    }
    // Volume signé du tétraèdre (origine, a, b, c)
    volume += (ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx)) / 6;
    // Aire du triangle
    const ux = bx - ax,
      uy = by - ay,
      uz = bz - az;
    const vx = cx - ax,
      vy = cy - ay,
      vz = cz - az;
    const nx = uy * vz - uz * vy,
      ny = uz * vx - ux * vz,
      nz = ux * vy - uy * vx;
    surface += Math.sqrt(nx * nx + ny * ny + nz * nz) / 2;
  }
  const round = (v: number, d = 2) => Math.round(v * 10 ** d) / 10 ** d;
  return {
    triangles: n,
    sizeMm: { x: round(maxX - minX), y: round(maxY - minY), z: round(maxZ - minZ) },
    volumeMm3: round(Math.abs(volume), 1),
    surfaceMm2: round(surface, 1),
  };
}

/**
 * Gabarit du plateau standard (Bambu Lab X1C : 256 mm). Au-delà, l'atelier
 * vérifie la faisabilité (autre machine ou découpe en plusieurs pièces) :
 * c'est un avertissement, jamais un refus automatique.
 */
export const STANDARD_PLATE_MM = 256;

export function exceedsStandardPlate(size: MeshAnalysis["sizeMm"]): boolean {
  return Math.max(size.x, size.y, size.z) > STANDARD_PLATE_MM;
}
