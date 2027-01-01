import * as THREE from "three";

const DEG = Math.PI / 180;

/** Matches three.js SphereGeometry UV (equirectangular, north at the top). */
export function latLonToVector3(lat: number, lon: number, radius: number, out = new THREE.Vector3()) {
  const theta = (90 - lat) * DEG;
  const phi = (lon + 180) * DEG;
  const sinTheta = Math.sin(theta);
  out.set(-sinTheta * Math.cos(phi) * radius, Math.cos(theta) * radius, sinTheta * Math.sin(phi) * radius);
  return out;
}

const yawQ = new THREE.Quaternion();
const pitchQ = new THREE.Quaternion();
const axisY = new THREE.Vector3(0, 1, 0);
const axisX = new THREE.Vector3(1, 0, 0);
const fromV = new THREE.Vector3();
const toV = new THREE.Vector3();
const align = new THREE.Quaternion();
const pole = new THREE.Vector3();
const desired = new THREE.Vector3();
const twist = new THREE.Quaternion();

export const globeSpin = {
  quat: new THREE.Quaternion().setFromAxisAngle(axisY, -Math.PI / 2),
  target: new THREE.Quaternion(),
  focusing: false,
  dragging: false,
  dragged: false,
  yawVel: 0,
  pitchVel: 0,
  resumeAt: 0,
  reduced: false,
};

export function noteInteraction(holdMs: number) {
  globeSpin.resumeAt = performance.now() + holdMs;
}

export function markDragSample(dx: number, dy: number, dt: number) {
  const yaw = dx * 0.0051;
  const pitch = dy * 0.0038;
  yawQ.setFromAxisAngle(axisY, yaw);
  pitchQ.setFromAxisAngle(axisX, pitch);
  globeSpin.quat.premultiply(pitchQ).premultiply(yawQ);
  globeSpin.focusing = false;
  const safe = Math.max(dt, 0.008);
  globeSpin.yawVel = THREE.MathUtils.clamp(yaw / safe, -1.8, 1.8);
  globeSpin.pitchVel = THREE.MathUtils.clamp(pitch / safe, -1.4, 1.4);
  noteInteraction(2600);
}

/** Quaternion that brings `localPoint` onto `camDir` while keeping north upright. */
export function focusLocalPoint(localPoint: THREE.Vector3, camDir: THREE.Vector3) {
  fromV.copy(localPoint).normalize();
  toV.copy(camDir).normalize();
  align.setFromUnitVectors(fromV, toV);

  pole.set(0, 1, 0).applyQuaternion(align);
  pole.addScaledVector(toV, -pole.dot(toV));

  desired.set(0, 1, 0);
  desired.addScaledVector(toV, -desired.dot(toV));

  if (pole.lengthSq() < 1e-6 || desired.lengthSq() < 1e-6) {
    globeSpin.target.copy(align);
  } else {
    pole.normalize();
    desired.normalize();
    twist.setFromUnitVectors(pole, desired);
    globeSpin.target.copy(twist).multiply(align);
  }

  globeSpin.focusing = true;
  globeSpin.yawVel = 0;
  globeSpin.pitchVel = 0;
  globeSpin.dragging = false;
  noteInteraction(globeSpin.reduced ? 800 : 9000);
}

export function stepSpin(dt: number, autoEnabled: boolean) {
  const spin = globeSpin;
  if (spin.focusing) {
    const lambda = spin.reduced ? 18 : 4.6;
    spin.quat.slerp(spin.target, 1 - Math.exp(-lambda * dt));
    if (spin.quat.angleTo(spin.target) < 0.005) {
      spin.quat.copy(spin.target);
      spin.focusing = false;
      noteInteraction(spin.reduced ? 300 : 5600);
    }
    return;
  }

  const coasting = Math.abs(spin.yawVel) > 0.02 || Math.abs(spin.pitchVel) > 0.02;
  if (!spin.dragging && coasting) {
    yawQ.setFromAxisAngle(axisY, spin.yawVel * dt);
    pitchQ.setFromAxisAngle(axisX, spin.pitchVel * dt);
    spin.quat.premultiply(pitchQ).premultiply(yawQ);
    const decay = Math.exp(-3.1 * dt);
    spin.yawVel *= decay;
    spin.pitchVel *= decay;
    noteInteraction(420);
    return;
  }

  if (spin.dragging || !autoEnabled || performance.now() < spin.resumeAt) return;
  yawQ.setFromAxisAngle(axisY, 0.078 * dt);
  spin.quat.premultiply(yawQ);
}
