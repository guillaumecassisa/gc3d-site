import { describe, expect, it } from "vitest";
import {
  analyzeTriangles,
  exceedsStandardPlate,
  formatFromName,
  parseStl,
  sniffModelFormat,
} from "@/features/print3d/analysis";

/** Cube fermé de côté `s` mm (12 triangles, normales sortantes). */
function cubeTriangles(s: number): number[][] {
  const v = [
    [0, 0, 0],
    [s, 0, 0],
    [s, s, 0],
    [0, s, 0],
    [0, 0, s],
    [s, 0, s],
    [s, s, s],
    [0, s, s],
  ];
  const f = [
    [0, 2, 1],
    [0, 3, 2],
    [4, 5, 6],
    [4, 6, 7],
    [0, 1, 5],
    [0, 5, 4],
    [1, 2, 6],
    [1, 6, 5],
    [2, 3, 7],
    [2, 7, 6],
    [3, 0, 4],
    [3, 4, 7],
  ];
  return f.map((t) => t.flatMap((i) => v[i]));
}

function binaryStl(tris: number[][]): Uint8Array {
  const buf = new ArrayBuffer(84 + tris.length * 50);
  const view = new DataView(buf);
  view.setUint32(80, tris.length, true);
  tris.forEach((t, i) => t.forEach((val, j) => view.setFloat32(84 + i * 50 + 12 + j * 4, val, true)));
  return new Uint8Array(buf);
}

function asciiStl(tris: number[][]): Uint8Array {
  const body = tris
    .map(
      (t) =>
        `facet normal 0 0 0\n outer loop\n${[0, 3, 6].map((o) => `  vertex ${t[o]} ${t[o + 1]} ${t[o + 2]}`).join("\n")}\n endloop\nendfacet`,
    )
    .join("\n");
  return new TextEncoder().encode(`solid cube\n${body}\nendsolid cube\n`);
}

describe("analyse des modèles 3D", () => {
  it("mesure un cube de 20 mm (STL binaire)", () => {
    const bytes = binaryStl(cubeTriangles(20));
    expect(sniffModelFormat(bytes)).toBe("stl");
    const a = analyzeTriangles(parseStl(bytes));
    expect(a.triangles).toBe(12);
    expect(a.sizeMm).toEqual({ x: 20, y: 20, z: 20 });
    expect(a.volumeMm3).toBeCloseTo(8000, 0);
    expect(a.surfaceMm2).toBeCloseTo(2400, 0);
  });

  it("lit un STL ASCII", () => {
    const bytes = asciiStl(cubeTriangles(10));
    expect(sniffModelFormat(bytes)).toBe("stl");
    expect(analyzeTriangles(parseStl(bytes)).volumeMm3).toBeCloseTo(1000, 0);
  });

  it("reconnaît OBJ et 3MF par leur contenu, refuse le reste", () => {
    expect(sniffModelFormat(new TextEncoder().encode("# export\nv 0 0 0\nv 1 0 0\nf 1 2 3\n"))).toBe("obj");
    expect(sniffModelFormat(new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0, 0]))).toBe("3mf");
    expect(sniffModelFormat(new TextEncoder().encode("<html><script>alert(1)</script>"))).toBeNull();
    expect(sniffModelFormat(new Uint8Array([0x25, 0x50, 0x44, 0x46]))).toBeNull(); // PDF
  });

  it("vérifie l'extension et le gabarit du plateau", () => {
    expect(formatFromName("Pièce.STL")).toBe("stl");
    expect(formatFromName("piece.exe")).toBeNull();
    expect(exceedsStandardPlate({ x: 200, y: 100, z: 50 })).toBe(false);
    expect(exceedsStandardPlate({ x: 300, y: 100, z: 50 })).toBe(true);
  });

  it("refuse un modèle vide ou corrompu", () => {
    expect(() => analyzeTriangles([])).toThrow();
    expect(() => analyzeTriangles([0, 0, 0, NaN, 0, 0, 0, 1, 0])).toThrow();
  });
});
