
let scene, camera, renderer;
let world; // Mundo de físicas (Cannon)
let minionMesh, minionBody;
let lastTime;
const keys = {};
let cameraMode = 'far'; 

let cameraYaw = Math.PI / 4;   // ángulo horizontal de la cámara
let cameraPitch = 0.35;        // ángulo vertical
let isPointerDown = false;
let lastPointerX = 0;
let lastPointerY = 0;
const pointerSensitivity = 0.005;

// Materiales de físicas
let groundMaterial, minionMaterial;
let contactMaterialCreated = false;

if (!window.THREE) {
  console.error('Three.js no se cargó. Revisa el <script> en index.html');
} else if (!window.CANNON) {
  console.error('Cannon.js no se cargó. Revisa el <script> en index.html');
} else {
  init();
  animate();
}

function isMinionOnGround() {
  return (
    minionBody.position.y < 1.05 &&
    Math.abs(minionBody.velocity.y) < 0.1
  );
}

//  INICIALIZACIÓN 
function init() {
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x87ceeb);

  camera = new THREE.PerspectiveCamera(
    60,
    window.innerWidth / window.innerHeight,
    0.1,
    1000
  );
  camera.position.set(6, 5, 10);
  camera.lookAt(0, 1, 0);

  const canvas = document.getElementById('scene');
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  createHud();

  world = new CANNON.World();
  world.gravity.set(0, -9.82, 0);
  world.broadphase = new CANNON.NaiveBroadphase();
  world.solver.iterations = 10;

  createLightsAndSky();
  createGround();
  createMinion();
  createParkProps();
  createWalls();

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('resize', onWindowResize);

  document.addEventListener('mousedown', onPointerDown);
  document.addEventListener('mouseup', onPointerUp);
  document.addEventListener('mouseleave', onPointerUp);
  document.addEventListener('mousemove', onPointerMove);
}

// HUD 
  function createHud() {
  const hud = document.createElement('div');
  hud.id = 'hud';
  hud.textContent =
    'Controles:\n' +
    'W, A, S, D: mover \n' +
    'Espacio: saltar\n' +
    'Shift: correr\n' +
    'C: cambiar modo de cámara (cerca/lejos)\n' +
  document.body.appendChild(hud);
}

//LUCES, SOL Y NUBES
function createLightsAndSky() {
  const ambientLight = new THREE.AmbientLight(0xffffff, 0.4);
  scene.add(ambientLight);

  const dirLight = new THREE.DirectionalLight(0xffffff, 0.9);
  dirLight.position.set(-30, 40, 20);
  dirLight.castShadow = true;
  dirLight.shadow.mapSize.set(2048, 2048);
  dirLight.shadow.camera.near = 0.5;
  dirLight.shadow.camera.far = 80;
  dirLight.shadow.camera.left = -40;
  dirLight.shadow.camera.right = 40;
  dirLight.shadow.camera.top = 40;
  dirLight.shadow.camera.bottom = -40;
  dirLight.target.position.set(0, 0, 0);
  scene.add(dirLight.target);
  scene.add(dirLight);

  const sunGeom = new THREE.SphereGeometry(2.5, 32, 32);
  const sunMat = new THREE.MeshBasicMaterial({ color: 0xfff4b2 });
  const sunMesh = new THREE.Mesh(sunGeom, sunMat);
  sunMesh.position.copy(dirLight.position);
  scene.add(sunMesh);

  createCloud(10, 20, -10);
  createCloud(-15, 22, 5);
  createCloud(5, 24, 15);
  createCloud(-5, 19, -18);
  createCloud(18, 23, 8);
  createCloud(-20, 21, -12);
}

function createCloud(x, y, z) {
  const cloud = new THREE.Group();
  const cloudMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.9,
  });

  const parts = [
    { offset: [0, 0, 0], scale: 1.6 },
    { offset: [1.2, 0.2, 0.2], scale: 1.2 },
    { offset: [-1.3, 0.1, -0.1], scale: 1.1 },
    { offset: [0.5, -0.1, -0.6], scale: 0.9 },
  ];

  parts.forEach((p) => {
    const g = new THREE.SphereGeometry(1, 16, 16);
    const m = new THREE.Mesh(g, cloudMat);
    m.position.set(p.offset[0], p.offset[1], p.offset[2]);
    m.scale.setScalar(p.scale);
    cloud.add(m);
  });

  cloud.position.set(x, y, z);
  scene.add(cloud);
}

//PISO Y CAMINO 
function createGround() {
  const groundGeometry = new THREE.PlaneGeometry(60, 60);
  const groundMaterialVisual = new THREE.MeshStandardMaterial({
    color: 0x3aa655,
  });
  const groundMesh = new THREE.Mesh(groundGeometry, groundMaterialVisual);
  groundMesh.rotation.x = -Math.PI / 2;
  groundMesh.receiveShadow = true;
  scene.add(groundMesh);

  const pathGeometry = new THREE.PlaneGeometry(5, 60);
  const pathMaterial = new THREE.MeshStandardMaterial({ color: 0x8b6c42 });
  const pathMesh = new THREE.Mesh(pathGeometry, pathMaterial);
  pathMesh.rotation.x = -Math.PI / 2;
  pathMesh.position.set(0, 0.001, 0);
  pathMesh.receiveShadow = true;
  scene.add(pathMesh);

  // Físicas
  groundMaterial = new CANNON.Material('groundMaterial');
  const groundShape = new CANNON.Plane();
  const groundBody = new CANNON.Body({
    mass: 0,
    material: groundMaterial,
  });
  groundBody.addShape(groundShape);
  groundBody.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
  world.addBody(groundBody);
}

//MINION 
function createMinion() {
  const minionGroup = new THREE.Group();

  // Cuerpo
  const bodyGeom = new THREE.CylinderGeometry(0.6, 0.6, 1.8, 32);
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0xffe135 });
  const bodyMesh = new THREE.Mesh(bodyGeom, bodyMat);
  bodyMesh.castShadow = true;
  bodyMesh.position.y = 1.0;
  minionGroup.add(bodyMesh);

  // Overol 
  const overallGeom = new THREE.BoxGeometry(1.2, 0.8, 0.8);
  const overallMat = new THREE.MeshStandardMaterial({ color: 0x0047ab });
  const overallMesh = new THREE.Mesh(overallGeom, overallMat);
  overallMesh.castShadow = true;
  overallMesh.position.set(0, 0.75, 0);
  minionGroup.add(overallMesh);

  // Cinta de goggles
  const bandGeom = new THREE.BoxGeometry(1.3, 0.2, 0.9);
  const bandMat = new THREE.MeshStandardMaterial({ color: 0x555555 });
  const bandMesh = new THREE.Mesh(bandGeom, bandMat);
  bandMesh.castShadow = true;
  bandMesh.position.set(0, 1.25, 0);
  minionGroup.add(bandMesh);

  // Ojos
  const eyeGeom = new THREE.SphereGeometry(0.16, 16, 16);
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0xffffff });

  const leftEye = new THREE.Mesh(eyeGeom, eyeMat);
  leftEye.castShadow = true;
  leftEye.position.set(-0.18, 1.3, 0.56);
  minionGroup.add(leftEye);

  const rightEye = new THREE.Mesh(eyeGeom, eyeMat);
  rightEye.castShadow = true;
  rightEye.position.set(0.18, 1.3, 0.56);
  minionGroup.add(rightEye);

  const pupilGeom = new THREE.SphereGeometry(0.08, 16, 16);
  const pupilMat = new THREE.MeshStandardMaterial({ color: 0x000000 });

  const leftPupil = new THREE.Mesh(pupilGeom, pupilMat);
  leftPupil.castShadow = true;
  leftPupil.position.set(-0.18, 1.3, 0.66);
  minionGroup.add(leftPupil);

  const rightPupil = new THREE.Mesh(pupilGeom, pupilMat);
  rightPupil.castShadow = true;
  rightPupil.position.set(0.18, 1.3, 0.66);
  minionGroup.add(rightPupil);

  // Boca
  const mouthGeom = new THREE.BoxGeometry(0.6, 0.05, 0.02);
  const mouthMat = new THREE.MeshStandardMaterial({ color: 0x442200 });
  const mouthMesh = new THREE.Mesh(mouthGeom, mouthMat);
  mouthMesh.position.set(0, 1.05, 0.61);
  minionGroup.add(mouthMesh);

  // Brazos
  const armGeom = new THREE.CylinderGeometry(0.1, 0.1, 0.8, 16);
  const armMat = new THREE.MeshStandardMaterial({ color: 0xffe135 });

  const leftArm = new THREE.Mesh(armGeom, armMat);
  leftArm.castShadow = true;
  leftArm.position.set(-0.8, 0.9, 0);
  leftArm.rotation.z = Math.PI / 2.5;
  minionGroup.add(leftArm);

  const rightArm = new THREE.Mesh(armGeom, armMat);
  rightArm.castShadow = true;
  rightArm.position.set(0.8, 0.9, 0);
  rightArm.rotation.z = -Math.PI / 2.5;
  minionGroup.add(rightArm);

  // Guantes
  const gloveGeom = new THREE.SphereGeometry(0.16, 16, 16);
  const gloveMat = new THREE.MeshStandardMaterial({ color: 0x111111 });

  const leftGlove = new THREE.Mesh(gloveGeom, gloveMat);
  leftGlove.castShadow = true;
  leftGlove.position.set(-1.1, 0.85, 0);
  minionGroup.add(leftGlove);

  const rightGlove = new THREE.Mesh(gloveGeom, gloveMat);
  rightGlove.castShadow = true;
  rightGlove.position.set(1.1, 0.85, 0);
  minionGroup.add(rightGlove);

  // Zapatos 
  const shoeGeom = new THREE.BoxGeometry(0.45, 0.2, 0.7);
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0x111111 });

  const leftShoe = new THREE.Mesh(shoeGeom, shoeMat);
  leftShoe.castShadow = true;
  leftShoe.position.set(-0.25, 0.25, 0.25);
  minionGroup.add(leftShoe);

  const rightShoe = new THREE.Mesh(shoeGeom, shoeMat);
  rightShoe.castShadow = true;
  rightShoe.position.set(0.25, 0.25, 0.25);
  minionGroup.add(rightShoe);

  // Pelitos
  const hairGeom = new THREE.CylinderGeometry(0.03, 0.03, 0.4, 8);
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x000000 });
  for (let i = -1; i <= 1; i++) {
    const hair = new THREE.Mesh(hairGeom, hairMat);
    hair.castShadow = true;
    hair.position.set(0.1 * i, 1.95, -0.05 * i);
    hair.rotation.z = (i * Math.PI) / 10;
    minionGroup.add(hair);
  }

  minionGroup.position.set(0, 0, 0);
  scene.add(minionGroup);
  minionMesh = minionGroup;

  // Físicas
  minionMaterial = new CANNON.Material('minionMaterial');
  const halfExtents = new CANNON.Vec3(0.7, 1.0, 0.5);
  const boxShape = new CANNON.Box(halfExtents);
  minionBody = new CANNON.Body({
    mass: 5,
    material: minionMaterial,
  });
  minionBody.addShape(boxShape);
  minionBody.position.set(0, 1.0, 0);
  minionBody.fixedRotation = true; // no rueda
  minionBody.updateMassProperties();
  world.addBody(minionBody);

  // Contacto suelo-minion para que no se frene
  if (groundMaterial && minionMaterial && !contactMaterialCreated) {
    const contact = new CANNON.ContactMaterial(groundMaterial, minionMaterial, {
      friction: 0.0,
      restitution: 0.0,
    });
    world.addContactMaterial(contact);
    contactMaterialCreated = true;
  }
}

//BANCAS Y ÁRBOLES 
function createParkProps() {
  const benchMaterial = new THREE.MeshStandardMaterial({ color: 0x8b5a2b });

  function createBench(x, z) {
    const group = new THREE.Group();

    const seatGeom = new THREE.BoxGeometry(2.0, 0.2, 0.5);
    const seat = new THREE.Mesh(seatGeom, benchMaterial);
    seat.castShadow = true;
    seat.position.y = 0.5;
    group.add(seat);

    const backGeom = new THREE.BoxGeometry(2.0, 0.8, 0.1);
    const back = new THREE.Mesh(backGeom, benchMaterial);
    back.castShadow = true;
    back.position.set(0, 1.0, -0.2);
    group.add(back);

    const legGeom = new THREE.BoxGeometry(0.1, 0.5, 0.4);
    const leg1 = new THREE.Mesh(legGeom, benchMaterial);
    leg1.castShadow = true;
    leg1.position.set(-0.9, 0.25, 0);
    group.add(leg1);

    const leg2 = leg1.clone();
    leg2.position.x = 0.9;
    group.add(leg2);

    group.position.set(x, 0, z);
    scene.add(group);
  }

  createBench(5, 1);
  createBench(-5, -3);
  createBench(0, 7);
  createBench(8, -6);
  createBench(-10, 5);
  createBench(12, 10);
  createBench(-12, -8);

  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x8b4513 });
  const leavesMat = new THREE.MeshStandardMaterial({ color: 0x228b22 });

  function createTree(x, z) {
    const group = new THREE.Group();
    const trunkGeom = new THREE.CylinderGeometry(0.25, 0.25, 2.5, 16);
    const trunk = new THREE.Mesh(trunkGeom, trunkMat);
    trunk.castShadow = true;
    trunk.position.y = 1.25;
    group.add(trunk);

    const leavesGeom = new THREE.SphereGeometry(1.5, 16, 16);
    const leaves = new THREE.Mesh(leavesGeom, leavesMat);
    leaves.castShadow = true;
    leaves.position.y = 3.2;
    group.add(leaves);

    group.position.set(x, 0, z);
    scene.add(group);
  }

  createTree(8, 8);
  createTree(-8, 6);
  createTree(-6, -7);
  createTree(7, -5);
  createTree(15, 3);
  createTree(-15, -4);
  createTree(-18, 10);
  createTree(18, -10);
}

// PAREDES
function createWalls() {
  const wallMat = new THREE.MeshStandardMaterial({
    color: 0xc0c0c0,
    roughness: 0.8,
    metalness: 0.1,
  });

  const thickness = 1;
  const height = 6;
  const length = 60;

  const wallGeomX = new THREE.BoxGeometry(thickness, height, length);
  const wallPosX = 30 + thickness / 2;
  const wall1 = new THREE.Mesh(wallGeomX, wallMat);
  wall1.castShadow = true;
  wall1.receiveShadow = true;
  wall1.position.set(wallPosX, height / 2, 0);
  scene.add(wall1);

  const wall2 = wall1.clone();
  wall2.position.set(-wallPosX, height / 2, 0);
  scene.add(wall2);

  const wallGeomZ = new THREE.BoxGeometry(length, height, thickness);
  const wallPosZ = 30 + thickness / 2;
  const wall3 = new THREE.Mesh(wallGeomZ, wallMat);
  wall3.castShadow = true;
  wall3.receiveShadow = true;
  wall3.position.set(0, height / 2, wallPosZ);
  scene.add(wall3);

  const wall4 = wall3.clone();
  wall4.position.set(0, height / 2, -wallPosZ);
  scene.add(wall4);

  const edgeMat = new THREE.MeshStandardMaterial({ color: 0x3aa655 });
  const edgeHeight = 0.5;
  const edgeGeomX = new THREE.BoxGeometry(thickness, edgeHeight, length - 2);
  const edgeGeomZ = new THREE.BoxGeometry(length - 2, edgeHeight, thickness);

  function createEdge(geom, x, z) {
    const edge = new THREE.Mesh(geom, edgeMat);
    edge.receiveShadow = true;
    edge.position.set(x, edgeHeight / 2, z);
    scene.add(edge);
  }

  createEdge(edgeGeomX, wallPosX - thickness / 2 - 0.01, 0);
  createEdge(edgeGeomX, -wallPosX + thickness / 2 + 0.01, 0);
  createEdge(edgeGeomZ, 0, wallPosZ - thickness / 2 - 0.01);
  createEdge(edgeGeomZ, 0, -wallPosZ + thickness / 2 + 0.01);

  const halfX = new CANNON.Vec3(thickness / 2, height / 2, length / 2);
  const halfZ = new CANNON.Vec3(length / 2, height / 2, thickness / 2);

  const body1 = new CANNON.Body({ mass: 0 });
  body1.addShape(new CANNON.Box(halfX));
  body1.position.set(wallPosX, height / 2, 0);
  world.addBody(body1);

  const body2 = new CANNON.Body({ mass: 0 });
  body2.addShape(new CANNON.Box(halfX));
  body2.position.set(-wallPosX, height / 2, 0);
  world.addBody(body2);

  const body3 = new CANNON.Body({ mass: 0 });
  body3.addShape(new CANNON.Box(halfZ));
  body3.position.set(0, height / 2, wallPosZ);
  world.addBody(body3);

  const body4 = new CANNON.Body({ mass: 0 });
  body4.addShape(new CANNON.Box(halfZ));
  body4.position.set(0, height / 2, -wallPosZ);
  world.addBody(body4);
}

// TECLADO
function onKeyDown(e) {
  keys[e.code] = true;

  if (e.code === 'Space') {
    if (isMinionOnGround()) minionBody.velocity.y = 7.5;
  }
  if (e.code === 'KeyR') resetMinion();
  if (e.code === 'KeyC') toggleCameraMode();
}

function onKeyUp(e) {
  keys[e.code] = false;
}

//RATÓN PARA CÁMARA 
function onPointerDown(e) {
  if (e.button === 0) {
    isPointerDown = true;
    lastPointerX = e.clientX;
    lastPointerY = e.clientY;
  }
}

function onPointerUp() {
  isPointerDown = false;
}

function onPointerMove(e) {
  if (!isPointerDown) return;

  const dx = e.clientX - lastPointerX;
  const dy = e.clientY - lastPointerY;
  lastPointerX = e.clientX;
  lastPointerY = e.clientY;

  cameraYaw -= dx * pointerSensitivity;
  cameraPitch -= dy * pointerSensitivity;

  const maxPitch = 1.4;   // más hacia arriba
  const minPitch = -0.3;  // un poco hacia abajo
  cameraPitch = Math.max(minPitch, Math.min(maxPitch, cameraPitch));
}

// RESET
function resetMinion() {
  minionBody.position.set(0, 1.0, 0);
  minionBody.velocity.set(0, 0, 0);
  minionBody.angularVelocity.set(0, 0, 0);
  minionBody.quaternion.set(0, 0, 0, 1);
  if (minionMesh) {
    minionMesh.position.set(0, 1.0, 0);
    minionMesh.rotation.set(0, 0, 0);
  }
}

function toggleCameraMode() {
  cameraMode = cameraMode === 'far' ? 'close' : 'far';
}

//ANIMACIÓN 
function animate(time) {
  requestAnimationFrame(animate);

  const fixedTimeStep = 1 / 60;
  if (!lastTime) lastTime = time;
  let delta = (time - lastTime) / 1000;
  lastTime = time;
  if (delta > 0.1) delta = fixedTimeStep;

  world.step(fixedTimeStep, delta, 3);
  updateMinionMovement();
  syncGraphicsWithPhysics();
  followMinionWithCamera();
  renderer.render(scene, camera);
}

//MOVIMIENTO (RÁPIDO)
function updateMinionMovement() {
  const baseSpeed = 14; // más rápido
  const runMultiplier =
    keys['ShiftLeft'] || keys['ShiftRight'] ? 1.8 : 1.0;
  const speed = baseSpeed * runMultiplier;

  let forward = 0;
  let strafe = 0;

  if (keys['KeyW']) forward += 1;
  if (keys['KeyS']) forward -= 1;
  if (keys['KeyD']) strafe += 1;
  if (keys['KeyA']) strafe -= 1;

  if (forward === 0 && strafe === 0) {
    // pequeño frenado cuando sueltas
    minionBody.velocity.x *= 0.9;
    minionBody.velocity.z *= 0.9;
    return;
  }

  const len = Math.hypot(forward, strafe);
  forward /= len;
  strafe /= len;

  const forwardX = -Math.sin(cameraYaw);
  const forwardZ = -Math.cos(cameraYaw);
  const rightX = -forwardZ;
  const rightZ = forwardX;

  const moveX = forward * forwardX + strafe * rightX;
  const moveZ = forward * forwardZ + strafe * rightZ;

  minionBody.velocity.x = moveX * speed;
  minionBody.velocity.z = moveZ * speed;

  // Minion mira hacia donde se mueve (para sensación de tercera persona)
  const angle = Math.atan2(moveX, moveZ);
  if (minionMesh) {
    minionMesh.rotation.y = angle;
  }
}

//SINCRONIZAR GRÁFICOS CON FÍSICAS
function syncGraphicsWithPhysics() {
  if (!minionMesh || !minionBody) return;
  minionMesh.position.copy(minionBody.position);
  
}

//CÁMARA TIPO "CASI PRIMERA PERSONA"
function followMinionWithCamera() {
  if (!minionBody) return;

  const distance = cameraMode === 'far' ? 8 : 5;

  const offsetX = distance * Math.cos(cameraPitch) * Math.sin(cameraYaw);
  const offsetY = distance * Math.sin(cameraPitch);
  const offsetZ = distance * Math.cos(cameraPitch) * Math.cos(cameraYaw);

  const minionPos = new THREE.Vector3(
    minionBody.position.x,
    minionBody.position.y + 0.9,
    minionBody.position.z
  );

  const desiredPos = new THREE.Vector3(
    minionPos.x + offsetX,
    minionPos.y + offsetY,
    minionPos.z + offsetZ
  );

  camera.position.lerp(desiredPos, 0.25); // más pegada al minion
  camera.lookAt(minionPos);
}

// RESIZE
function onWindowResize() {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
}
