"use client";

import * as THREE from "three";
import { STLLoader } from "three/examples/jsm/loaders/STLLoader.js";
import { OBJLoader } from "three/examples/jsm/loaders/OBJLoader.js";
import { ThreeMFLoader } from "three/examples/jsm/loaders/3MFLoader.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { analyzeTriangles, formatFromName, type MeshAnalysis, type ModelFormat } from "@/features/print3d/analysis";

export type LoadedModel = { format: ModelFormat; geometry: THREE.BufferGeometry; analysis: MeshAnalysis };

/** Fusionne tous les maillages d'un objet en une géométrie (positions seules, coordonnées monde). */
function mergeObject(root: THREE.Object3D): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  root.updateMatrixWorld(true);
  root.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry) return;
    let g = mesh.geometry.clone();
    g.applyMatrix4(mesh.matrixWorld);
    if (g.index) g = g.toNonIndexed();
    const clean = new THREE.BufferGeometry();
    clean.setAttribute("position", g.getAttribute("position"));
    parts.push(clean);
  });
  if (parts.length === 0) throw new Error("Aucun maillage dans le fichier");
  const merged = parts.length === 1 ? parts[0] : mergeGeometries(parts, false);
  if (!merged) throw new Error("Fusion impossible");
  return merged;
}

/** Lit le fichier dans le navigateur : aperçu immédiat, sans attendre l'envoi. */
export async function loadModelFile(file: File): Promise<LoadedModel> {
  const format = formatFromName(file.name);
  if (!format) throw new Error("Format non pris en charge (STL, OBJ ou 3MF)");
  const buffer = await file.arrayBuffer();

  let geometry: THREE.BufferGeometry;
  if (format === "stl") {
    geometry = new STLLoader().parse(buffer);
    if (geometry.index) geometry = geometry.toNonIndexed();
  } else if (format === "obj") {
    geometry = mergeObject(new OBJLoader().parse(new TextDecoder().decode(buffer)));
  } else {
    geometry = mergeObject(new ThreeMFLoader().parse(buffer));
  }

  const positions = geometry.getAttribute("position").array as Float32Array;
  const analysis = analyzeTriangles(positions);
  geometry.computeVertexNormals();
  return { format, geometry, analysis };
}
