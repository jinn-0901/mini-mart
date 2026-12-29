import React, { useCallback, useEffect, useRef, useState } from "react";
import * as THREE from "three";

const ITEMS = [
  { id:"water", name:"생수", price:1000, cost:500, color:"#65b9e8", stock:8, kind:"bottle" },
  { id:"ramen", name:"컵라면", price:1500, cost:850, color:"#f2a33a", stock:8, kind:"box" },
  { id:"cola", name:"콜라", price:1800, cost:950, color:"#a83c32", stock:8, kind:"can" },
  { id:"milk", name:"우유", price:2200, cost:1300, color:"#e9e8d9", stock:6, kind:"carton" },
  { id:"snack", name:"과자", price:1700, cost:900, color:"#e6c34e", stock:8, kind:"bag" },
  { id:"coffee", name:"커피", price:2000, cost:1100, color:"#74513c", stock:6, kind:"can" }
];

function money(n) { return Math.floor(n).toLocaleString("ko-KR") + "원"; }

function makeProduct(item, x, y, z, index) {
  const group = new THREE.Group();
  const material = new THREE.MeshStandardMaterial({ color:item.color, roughness:0.48, metalness:item.kind==="can" ? 0.35 : 0.02 });
  let mesh;
  if (item.kind === "bottle") {
    mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.105,0.12,0.42,16), material);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.045,0.045,0.055,12), new THREE.MeshStandardMaterial({color:"#d9edf4"}));
    cap.position.y=0.235; group.add(cap);
  } else if (item.kind === "can") {
    mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.105,0.105,0.32,20), material);
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.106,0.106,0.012,20), new THREE.MeshStandardMaterial({color:"#c4c9c9",metalness:0.75,roughness:0.25}));
    top.position.y=0.166; group.add(top);
  } else {
    mesh = new THREE.Mesh(new THREE.BoxGeometry(item.kind==="bag"?0.25:0.22,item.kind==="bag"?0.3:0.28,0.16), material);
  }
  mesh.castShadow=true; mesh.receiveShadow=true; group.add(mesh);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.012,0.13,0.166), new THREE.MeshStandardMaterial({color:"#ffffff",roughness:0.7}));
  stripe.position.set(0,0,0.084); group.add(stripe);
  group.position.set(x,y,z);
  group.userData = { itemId:item.id, label:item.name, slot:index };
  return group;
}

function StoreScene({ onSelect, onNearCounter, onStockShelf, onCatchThief, stock, customers, heldItem, onSceneReady }) {
  const mountRef = useRef(null);
  const apiRef = useRef(null);
  const customerGroupRef = useRef(null);
  const callbacksRef = useRef({onSelect,onNearCounter,onStockShelf,onCatchThief,onSceneReady});
  callbacksRef.current = {onSelect,onNearCounter,onStockShelf,onCatchThief,onSceneReady};
  const joystickRef = useRef(null);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#aab5b1");
    scene.fog = new THREE.Fog("#aab5b1", 12, 29);
    const camera = new THREE.PerspectiveCamera(68, mount.clientWidth/mount.clientHeight, 0.1, 80);
    camera.position.set(0,1.65,7.2);
    camera.rotation.order = "YXZ";
    const renderer = new THREE.WebGLRenderer({antialias:true, powerPreference:"high-performance"});
    renderer.setPixelRatio(Math.min(window.devicePixelRatio,1.7));
    renderer.setSize(mount.clientWidth,mount.clientHeight);
    renderer.shadowMap.enabled=true;
    renderer.shadowMap.type=THREE.PCFSoftShadowMap;
    renderer.outputColorSpace=THREE.SRGBColorSpace;
    renderer.toneMapping=THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure=1.15;
    mount.appendChild(renderer.domElement);

    scene.add(new THREE.HemisphereLight("#e4f0ff","#6b6254",2.0));
    const key = new THREE.DirectionalLight("#fff0d8",3.0);
    key.position.set(-4,9,5); key.castShadow=true;
    key.shadow.mapSize.set(1024,1024); key.shadow.camera.left=-12; key.shadow.camera.right=12; key.shadow.camera.top=12; key.shadow.camera.bottom=-12;
    scene.add(key);
    const ceilingLight = new THREE.PointLight("#fff1d6",28,14); ceilingLight.position.set(0,3.7,0); scene.add(ceilingLight);

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(18,18),new THREE.MeshStandardMaterial({color:"#777b76",roughness:0.86}));
    floor.rotation.x=-Math.PI/2; floor.position.y=0; floor.receiveShadow=true; scene.add(floor);
    const tileMat = new THREE.MeshStandardMaterial({color:"#999d96",roughness:0.92});
    for(let x=-8;x<=8;x+=1) for(let z=-7;z<=7;z+=1) {
      const line = new THREE.Mesh(new THREE.BoxGeometry(0.012,0.003,0.98),tileMat);
      line.position.set(x,0.006,z); scene.add(line);
      const line2 = new THREE.Mesh(new THREE.BoxGeometry(0.98,0.003,0.012),tileMat);
      line2.position.set(x,0.006,z); scene.add(line2);
    }
    const wallMat = new THREE.MeshStandardMaterial({color:"#d6d1c5",roughness:0.9});
    const back = new THREE.Mesh(new THREE.BoxGeometry(14,4,0.22),wallMat); back.position.set(0,2,-7); back.receiveShadow=true; scene.add(back);
    const left = new THREE.Mesh(new THREE.BoxGeometry(0.22,4,14),wallMat); left.position.set(-7,2,0); scene.add(left);
    const right = new THREE.Mesh(new THREE.BoxGeometry(0.22,4,14),wallMat); right.position.set(7,2,0); scene.add(right);
    const ceiling = new THREE.Mesh(new THREE.BoxGeometry(14,0.18,14),new THREE.MeshStandardMaterial({color:"#e8e5dc"})); ceiling.position.y=4; scene.add(ceiling);

    // Entrance glass and sign
    const glassMat = new THREE.MeshPhysicalMaterial({color:"#b7d9df",transparent:true,opacity:0.2,roughness:0.08,metalness:0.1});
    [-1.15,1.15].forEach(x=>{const panel=new THREE.Mesh(new THREE.BoxGeometry(0.48,2.7,0.06),glassMat);panel.position.set(x,1.4,6.88);scene.add(panel);});
    const doorFrame=new THREE.Mesh(new THREE.BoxGeometry(2.45,0.09,0.12),new THREE.MeshStandardMaterial({color:"#26332f",metalness:0.5}));doorFrame.position.set(0,2.78,6.88);scene.add(doorFrame);
    const sign = new THREE.Mesh(new THREE.BoxGeometry(4.8,0.48,0.18),new THREE.MeshStandardMaterial({color:"#174f3d",emissive:"#0b2419",emissiveIntensity:0.4}));
    sign.position.set(0,3.55,-6.82); scene.add(sign);
    const signText = document.createElement("canvas"); signText.width=512; signText.height=64;
    const ctx=signText.getContext("2d"); ctx.fillStyle="#ffffff"; ctx.font="bold 42px sans-serif"; ctx.textAlign="center"; ctx.fillText("MINI MART  24H",256,47);
    const signTex=new THREE.CanvasTexture(signText);
    const signFace=new THREE.Mesh(new THREE.PlaneGeometry(4.5,0.42),new THREE.MeshBasicMaterial({map:signTex,transparent:true}));
    signFace.position.set(0,3.55,-6.71); scene.add(signFace);

    const shelfMat=new THREE.MeshStandardMaterial({color:"#454b49",metalness:0.48,roughness:0.42});
    const shelfBoards=new THREE.MeshStandardMaterial({color:"#c5c1b5",roughness:0.65});
    const shelves=[];
    const shelfCounts=Object.fromEntries(ITEMS.map(i=>[i.id,0]));
    for(let row=0;row<2;row++) {
      const z=row===0?-2.5:0.4;
      const frame=new THREE.Mesh(new THREE.BoxGeometry(4.8,2.25,0.48),shelfMat);
      frame.position.set(-1.1,1.18,z); frame.castShadow=true; frame.receiveShadow=true; scene.add(frame);
      const backing=new THREE.Mesh(new THREE.BoxGeometry(4.68,2.08,0.035),new THREE.MeshStandardMaterial({color:"#777b78"}));
      backing.position.set(-1.1,1.18,z+0.245); scene.add(backing);
      for(let level=0;level<4;level++) {
        const board=new THREE.Mesh(new THREE.BoxGeometry(4.75,0.07,0.62),shelfBoards);
        board.position.set(-1.1,0.38+level*0.58,z+0.03); board.castShadow=true; board.receiveShadow=true; scene.add(board);
        for(let p=0;p<8;p++) {
          if(row===1&&level>=2)continue;
          const item=ITEMS[(row*4+level)%ITEMS.length];
          if(p>=item.stock)continue;
          const x=-3.12+p*0.58;
          const product=makeProduct(item,x,0.64+level*0.58,z+0.39,p);
          shelfCounts[item.id]++;
          product.userData.itemId=item.id; product.userData.label=item.name;
          product.traverse(o=>{if(o.isMesh)o.userData.itemId=item.id;});
          scene.add(product); shelves.push(product);
        }
      }
      // shelf edge price strips
      for(let level=0;level<4;level++) {
        const strip=new THREE.Mesh(new THREE.BoxGeometry(4.72,0.055,0.025),new THREE.MeshStandardMaterial({color:"#f0eee5"}));
        strip.position.set(-1.1,0.34+level*0.58,z+0.35); scene.add(strip);
      }
    }

    // Refrigerated drinks wall
    const cooler=new THREE.Mesh(new THREE.BoxGeometry(2.0,2.65,0.72),new THREE.MeshStandardMaterial({color:"#303c40",metalness:0.5,roughness:0.3}));
    cooler.position.set(5.65,1.35,-4.6); cooler.castShadow=true; scene.add(cooler);
    const coolerGlass=new THREE.Mesh(new THREE.BoxGeometry(1.78,2.35,0.045),new THREE.MeshPhysicalMaterial({color:"#b9dce5",transparent:true,opacity:0.22,roughness:0.1,metalness:0.25}));
    coolerGlass.position.set(5.65,1.4,-4.2); scene.add(coolerGlass);
    for(let i=0;i<12;i++) {
      const p=makeProduct(ITEMS[i%3],5.15+(i%3)*0.48,0.58+Math.floor(i/3)*0.58,-4.12,i);
      scene.add(p); shelves.push(p);
    }

    // Checkout counter
    const counter=new THREE.Mesh(new THREE.BoxGeometry(2.8,1.05,1.05),new THREE.MeshStandardMaterial({color:"#59483a",roughness:0.55}));
    counter.position.set(4.2,0.52,3.2); counter.castShadow=true; counter.receiveShadow=true; scene.add(counter);
    const top=new THREE.Mesh(new THREE.BoxGeometry(2.9,0.09,1.12),new THREE.MeshStandardMaterial({color:"#262d2b",metalness:0.25,roughness:0.35}));
    top.position.set(4.2,1.08,3.2); scene.add(top);
    const register=new THREE.Mesh(new THREE.BoxGeometry(0.48,0.3,0.38),new THREE.MeshStandardMaterial({color:"#1d2727",metalness:0.35}));
    register.position.set(3.65,1.27,3.15); scene.add(register);
    const screen=new THREE.Mesh(new THREE.BoxGeometry(0.38,0.22,0.025),new THREE.MeshBasicMaterial({color:"#6ad5a1"}));
    screen.position.set(3.65,1.28,2.95); scene.add(screen);
    const monitorStand=new THREE.Mesh(new THREE.BoxGeometry(0.09,0.16,0.09),new THREE.MeshStandardMaterial({color:"#242b29",metalness:0.35}));monitorStand.position.set(3.65,1.12,2.96);scene.add(monitorStand);
    const scanner=new THREE.Mesh(new THREE.BoxGeometry(0.32,0.07,0.24),new THREE.MeshStandardMaterial({color:"#171d1c",roughness:0.35}));scanner.position.set(4.08,1.16,3.28);scene.add(scanner);
    const scannerTarget=new THREE.Mesh(new THREE.BoxGeometry(0.62,0.46,0.62),new THREE.MeshBasicMaterial({transparent:true,opacity:0,depthWrite:false}));scannerTarget.position.set(4.08,1.34,3.28);scene.add(scannerTarget);
    const scanGlass=new THREE.Mesh(new THREE.BoxGeometry(0.2,0.008,0.14),new THREE.MeshBasicMaterial({color:"#e85e55",emissive:"#e85e55"}));scanGlass.position.set(4.08,1.2,3.28);scene.add(scanGlass);
    const cardTerminal=new THREE.Mesh(new THREE.BoxGeometry(0.24,0.12,0.2),new THREE.MeshStandardMaterial({color:"#303b3a",metalness:0.3}));cardTerminal.position.set(4.65,1.17,3.05);scene.add(cardTerminal);
    const terminalScreen=new THREE.Mesh(new THREE.BoxGeometry(0.17,0.012,0.1),new THREE.MeshBasicMaterial({color:"#6aa7a0"}));terminalScreen.position.set(4.65,1.235,3.05);scene.add(terminalScreen);

    // Decorative wall panels, ceiling lights and entrance mat
    for(let i=0;i<4;i++) {
      const lamp=new THREE.Mesh(new THREE.BoxGeometry(2.2,0.06,0.42),new THREE.MeshStandardMaterial({color:"#fff7df",emissive:"#fff0c8",emissiveIntensity:0.7}));
      lamp.position.set(-4.5+i*3,3.82,1.2); scene.add(lamp);
    }
    const mat=new THREE.Mesh(new THREE.BoxGeometry(2.4,0.035,1.1),new THREE.MeshStandardMaterial({color:"#354b43",roughness:1}));
    mat.position.set(0,0.02,5.6); scene.add(mat);

    const customerGroup=new THREE.Group(); scene.add(customerGroup); customerGroupRef.current=customerGroup;
    const raycaster=new THREE.Raycaster();
    const pointer=new THREE.Vector2(0,0);
    const keys={};
    let yaw=0,pitch=0,locked=false,disposed=false;
    let touchSide=null,touchStartX=0,touchStartY=0,touchLastX=0,touchLastY=0,touchMoved=false;
    let touchMoveX=0,touchMoveY=0;
    const coarsePointer=window.matchMedia("(pointer: coarse)").matches || navigator.maxTouchPoints>0;
    const productMeshes=[];
    const placeProduct=(item)=>{const idx=ITEMS.findIndex(i=>i.id===item.id);const row=idx<4?0:1;const level=idx<4?idx:idx-4;const col=shelfCounts[item.id]||0;if(col>=8){return false;}const z=row===0?-2.5:0.4;const group=makeProduct(item,-3.12+col*0.58,0.64+level*0.58,z+0.39,col);group.userData.itemId=item.id;group.traverse(o=>{if(o.isMesh){o.userData.itemId=item.id;o.userData.productGroup=group;productMeshes.push(o);}});scene.add(group);shelfCounts[item.id]=col+1;return true;};
    const removeProduct=(itemId)=>{const mesh=productMeshes.find(o=>o.userData.itemId===itemId&&o.userData.productGroup?.parent===scene);const group=mesh?.userData.productGroup;if(!group)return false;scene.remove(group);group.traverse(o=>{if(o.isMesh){const index=productMeshes.indexOf(o);if(index>=0)productMeshes.splice(index,1);o.geometry?.dispose();if(Array.isArray(o.material))o.material.forEach(m=>m.dispose());else o.material?.dispose();}});shelfCounts[itemId]=Math.max(0,(shelfCounts[itemId]||1)-1);return true;};
    const shelfTargets=[];
    for(let row=0;row<2;row++){const target=new THREE.Mesh(new THREE.BoxGeometry(4.7,2.15,0.75),new THREE.MeshBasicMaterial({transparent:true,opacity:0,depthWrite:false}));target.position.set(-1.1,1.18,row===0?-2.5:0.4);target.userData.isShelf=true;scene.add(target);shelfTargets.push(target);}
    shelves.forEach(g=>g.traverse(o=>{if(o.isMesh){o.userData.productGroup=g;productMeshes.push(o);}}));
    const handGroup=new THREE.Group();handGroup.position.set(0.42,-0.38,-0.72);handGroup.rotation.set(-0.18,0.25,0.1);camera.add(handGroup);
    const setHeldProduct=item=>{while(handGroup.children.length){const o=handGroup.children.pop();o.traverse?.(m=>{if(m.geometry)m.geometry.dispose();if(m.material)m.material.dispose();});}if(item){const obj=makeProduct(item,0,0,0,0);obj.scale.setScalar(0.82);obj.rotation.y=-0.25;handGroup.add(obj);}};
    const joy=joystickRef.current;let joyPointer=null;
    const joyDown=e=>{e.preventDefault();e.stopPropagation();joyPointer=e.pointerId;joy.setPointerCapture?.(e.pointerId);joyMove(e);};
    const joyMove=e=>{if(joyPointer!==e.pointerId)return;e.preventDefault();const r=joy.getBoundingClientRect();const dx=(e.clientX-(r.left+r.width/2))/(r.width*0.34);const dy=(e.clientY-(r.top+r.height/2))/(r.height*0.34);touchMoveX=THREE.MathUtils.clamp(dx,-1,1);touchMoveY=THREE.MathUtils.clamp(dy,-1,1);const knob=joy.querySelector(".joystick-knob");if(knob)knob.style.transform=`translate(${touchMoveX*31}px, ${touchMoveY*31}px)`;};
    const joyUp=e=>{if(joyPointer!==e.pointerId)return;e.preventDefault();joyPointer=null;touchMoveX=0;touchMoveY=0;const knob=joy.querySelector(".joystick-knob");if(knob)knob.style.transform="translate(0,0)";};
    joy?.addEventListener("pointerdown",joyDown);joy?.addEventListener("pointermove",joyMove);joy?.addEventListener("pointerup",joyUp);joy?.addEventListener("pointercancel",joyUp);
    const onKeyDown=e=>{keys[e.code]=true;if(["Space","ArrowUp","ArrowDown"].includes(e.code))e.preventDefault();if(e.code==="KeyE")interact();};
    const onKeyUp=e=>{keys[e.code]=false;};
    const onMouseMove=e=>{if(!locked)return;yaw-=e.movementX*0.0022;pitch-=e.movementY*0.0018;pitch=Math.max(-1.15,Math.min(1.15,pitch));camera.rotation.set(pitch,yaw,0,"YXZ");};
    const onPointerDown=e=>{
      if(e.pointerType!=="touch")return;
      if(e.clientX < window.innerWidth*0.48)return;
      e.preventDefault();renderer.domElement.setPointerCapture?.(e.pointerId);
      touchSide="look";touchStartX=touchLastX=e.clientX;touchStartY=touchLastY=e.clientY;touchMoved=false;
    };
    const onPointerMove=e=>{
      if(e.pointerType!=="touch"||!touchSide)return;
      e.preventDefault();
      const dx=e.clientX-touchLastX,dy=e.clientY-touchLastY;
      if(Math.hypot(e.clientX-touchStartX,e.clientY-touchStartY)>7)touchMoved=true;
      if(touchSide==="look"){
        yaw-=dx*0.006;pitch=Math.max(-1.15,Math.min(1.15,pitch-dy*0.005));
        camera.rotation.set(pitch,yaw,0,"YXZ");
      }
      touchLastX=e.clientX;touchLastY=e.clientY;
    };
    const onPointerUp=e=>{
      if(e.pointerType!=="touch")return;
      touchSide=null;
    };
    const onClick=()=>{if(coarsePointer){if(!touchMoved)interact();touchMoved=false;return;}if(!locked){renderer.domElement.requestPointerLock?.();return;}interact();};
    function interact(){
      const thief=customerGroup.children.find(p=>p.userData.isThief);
      if(thief&&camera.position.distanceTo(thief.position)<1.9){callbacksRef.current.onCatchThief?.(thief.userData.customerId);return;}
      raycaster.setFromCamera(pointer,camera);
      const shelfHit=raycaster.intersectObjects(shelfTargets,false)[0];
      const productHit=raycaster.intersectObjects(productMeshes,false)[0];
      const scannerHit=raycaster.intersectObject(scannerTarget,false)[0];
      if(shelfHit&&shelfHit.distance<3.5)callbacksRef.current.onStockShelf?.();
      else if(productHit&&productHit.distance<3.5){const id=productHit.object.userData.itemId;const item=ITEMS.find(x=>x.id===id);if(item)callbacksRef.current.onSelect?.(item);}
      else if(scannerHit&&scannerHit.distance<3.5)callbacksRef.current.onNearCounter?.();
    }
    const onLock=()=>{locked=document.pointerLockElement===renderer.domElement;};
    window.addEventListener("keydown",onKeyDown);window.addEventListener("keyup",onKeyUp);
    window.addEventListener("mousemove",onMouseMove);document.addEventListener("pointerlockchange",onLock);
    renderer.domElement.addEventListener("click",onClick);
    renderer.domElement.addEventListener("pointerdown",onPointerDown,{passive:false});
    renderer.domElement.addEventListener("pointermove",onPointerMove,{passive:false});
    renderer.domElement.addEventListener("pointerup",onPointerUp);
    renderer.domElement.addEventListener("pointercancel",onPointerUp);
    const clock=new THREE.Clock();
    const animate=()=>{
      if(disposed)return;
      requestAnimationFrame(animate);
      const dt=Math.min(clock.getDelta(),0.05);
      customerGroup.children.forEach(person=>{const target=person.userData.target;if(target){const delta=target.clone().sub(person.position);if(delta.length()>0.08){delta.normalize();person.position.addScaledVector(delta,dt*1.05);person.rotation.y=Math.atan2(delta.x,delta.z);}}});
      const speed=keys.ShiftLeft?5.2:3.2;
      const forward=(keys.KeyW||keys.ArrowUp?1:0)-(keys.KeyS||keys.ArrowDown?1:0)-touchMoveY;
      const side=(keys.KeyD||keys.ArrowRight?1:0)-(keys.KeyA||keys.ArrowLeft?1:0)+touchMoveX;
      const dir=new THREE.Vector3(side,0,-forward).normalize().applyAxisAngle(new THREE.Vector3(0,1,0),yaw);
      camera.position.addScaledVector(dir,speed*dt);
      camera.position.x=THREE.MathUtils.clamp(camera.position.x,-6.2,6.2);
      camera.position.z=THREE.MathUtils.clamp(camera.position.z,-6.2,6.2);
      camera.position.y=1.65;
      renderer.render(scene,camera);
    };
    animate();
    const resize=()=>{const w=mount.clientWidth,h=mount.clientHeight;camera.aspect=w/h;camera.updateProjectionMatrix();renderer.setSize(w,h);};
    const observer=new ResizeObserver(resize);observer.observe(mount);
    apiRef.current={exit:()=>document.exitPointerLock?.(),camera,interact,placeProduct,removeProduct,setHeldProduct};
    setHeldProduct(heldItem);
    callbacksRef.current.onSceneReady?.(apiRef.current);
    return ()=>{
      joy?.removeEventListener("pointerdown",joyDown);joy?.removeEventListener("pointermove",joyMove);joy?.removeEventListener("pointerup",joyUp);joy?.removeEventListener("pointercancel",joyUp);
      disposed=true;observer.disconnect();window.removeEventListener("keydown",onKeyDown);window.removeEventListener("keyup",onKeyUp);
      window.removeEventListener("mousemove",onMouseMove);document.removeEventListener("pointerlockchange",onLock);
      renderer.domElement.removeEventListener("click",onClick);
      renderer.domElement.removeEventListener("pointerdown",onPointerDown);renderer.domElement.removeEventListener("pointermove",onPointerMove);
      renderer.domElement.removeEventListener("pointerup",onPointerUp);renderer.domElement.removeEventListener("pointercancel",onPointerUp);renderer.dispose();
      scene.traverse(o=>{if(o.geometry)o.geometry.dispose();if(o.material){if(Array.isArray(o.material))o.material.forEach(m=>m.dispose());else o.material.dispose();}});
      if(mount.contains(renderer.domElement))mount.removeChild(renderer.domElement);
    };
  },[]);

  useEffect(()=>{apiRef.current?.setHeldProduct?.(heldItem);},[heldItem]);
  useEffect(()=>{
    const group=customerGroupRef.current;if(!group)return;
    customers.forEach((customer,index)=>{
      let person=group.children.find(p=>p.userData.customerId===customer.id);
      if(!person){
        person=new THREE.Group();person.userData.customerId=customer.id;person.userData.isThief=customer.step==="theft";
        const palette=["#3e6476","#8b5546","#6e7651","#766184","#b07b45","#b64b43"];
        const body=new THREE.Mesh(new THREE.CylinderGeometry(0.19,0.24,0.72,12),new THREE.MeshStandardMaterial({color:customer.step==="theft"?"#b52f36":palette[customer.id%palette.length],roughness:0.82}));body.position.y=0.55;body.castShadow=true;person.add(body);
        const head=new THREE.Mesh(new THREE.SphereGeometry(0.17,14,12),new THREE.MeshStandardMaterial({color:"#d7ae8c",roughness:0.9}));head.position.y=1.06;head.castShadow=true;person.add(head);
        const bag=new THREE.Mesh(new THREE.BoxGeometry(0.22,0.28,0.16),new THREE.MeshStandardMaterial({color:"#b8a17b"}));bag.position.set(0.3,0.42,0.05);person.add(bag);
        person.position.set(customer.step==="theft"?3.2:0,0,customer.step==="theft"?0.8:6.3);group.add(person);
      }
      const checkoutIndex=customers.filter(c=>c.step==="checkout").findIndex(c=>c.id===customer.id);
      const target=customer.step==="theft"?new THREE.Vector3(0,0,6.4):customer.step==="entering"?new THREE.Vector3(0,0,4.6):customer.step==="browsing"?new THREE.Vector3(-2.4+(customer.id%3)*1.1,0,-0.4+(customer.id%2)*0.7):new THREE.Vector3(3.35-Math.max(0,checkoutIndex)*0.82,0,4.15+Math.max(0,checkoutIndex)*0.42);
      person.userData.target=target;
    });
    [...group.children].forEach(p=>{if(!customers.some(c=>c.id===p.userData.customerId)){group.remove(p);p.traverse(o=>{if(o.geometry)o.geometry.dispose();if(o.material)o.material.dispose();});}});
  },[customers]);
  return <><div className="scene" ref={mountRef} /><div className="mobile-joystick" ref={joystickRef}><div className="joystick-knob"/></div></>;
}

export default function App(){
  const [stock,setStock]=useState(()=>Object.fromEntries(ITEMS.map(i=>[i.id,i.stock])));
  const [backroom,setBackroom]=useState(()=>Object.fromEntries(ITEMS.map(i=>[i.id,12])));
  const [cash,setCash]=useState(50000);
  const [revenue,setRevenue]=useState(0);
  const [day,setDay]=useState(1);
  const [customers,setCustomers]=useState([]);
  const [selected,setSelected]=useState(null);
  const [notice,setNotice]=useState("영업 준비가 끝났습니다. 매장을 둘러보세요.");
  const [mode,setMode]=useState("store");
  const [posOpen,setPosOpen]=useState(false);
  const [heldItem,setHeldItem]=useState(null);
  const [order,setOrder]=useState({});
  const [queue,setQueue]=useState([]);
  const [scanned,setScanned]=useState([]);
  const [cashGiven,setCashGiven]=useState("5000");
  const [bagOption,setBagOption]=useState(true);
  const [counterAccess,setCounterAccess]=useState(false);
  const [lastDialogue,setLastDialogue]=useState("");
  const [spawnClock,setSpawnClock]=useState(0);
  const [open,setOpen]=useState(false);
  const [sceneApi,setSceneApi]=useState(null);
  const [sales,setSales]=useState(0);
  const [reputation,setReputation]=useState(75);
  const [combo,setCombo]=useState(0);
  const [expiredItemId,setExpiredItemId]=useState(null);
  const [rushActive,setRushActive]=useState(false);
  const expiredItemRef=useRef(null);
  const timerRef=useRef(null);
  const nextId=useRef(1);

  const spawnCustomer=useCallback(()=>{
    if(!open)return;
    setCustomers(prev=>{if(prev.length>=4)return prev;const item=ITEMS[Math.floor(Math.random()*ITEMS.length)];const id=nextId.current++;const isDifficult=Math.random()<0.28;return [...prev,{id,itemId:item.id,step:"entering",age:0,name:["민수","서연","지훈","지우","도윤","박사장"][Math.floor(Math.random()*6)],difficult:isDifficult,dialogue:isDifficult?["이거 1+1 아니에요? 아까 봤는데?","봉투 공짜죠? 당연히 줘야지.","현금영수증은요? 번호는 나중에 말할게요.","왜 이렇게 비싸요? 인터넷은 더 싼데.","빨리 계산 안 해요? 뒤에 사람 많잖아요."][Math.floor(Math.random()*5)]:["어서오세요~","삼각김밥 어디 있어요?","오늘 행사 상품 있어요?","아… 카드 두고 왔나?"][Math.floor(Math.random()*4)]}];});
  },[open]);
  useEffect(()=>{
    if(!open)return;
    let ticks=0,rushUntil=0,expiryUntil=0;
    timerRef.current=setInterval(()=>{
      ticks++;
      setCustomers(prev=>{
        const next=[];let abandoned=0,escaped=0;
        prev.forEach(c=>{
          const age=(c.age||0)+1;
          if(c.step==="theft"&&age>=8){escaped++;return;}
          const step=c.step==="entering"&&age>=2?"browsing":c.step==="browsing"&&age>=9?"checkout":c.step;
          if(step==="checkout"&&age>=30){abandoned++;return;}
          next.push({...c,age,step});
        });
        if(abandoned){setReputation(v=>Math.max(0,v-abandoned*6));setNotice("손님이 기다리다 나갔습니다. 평판 -"+(abandoned*6));setCombo(0);}
        if(escaped){setCash(v=>Math.max(0,v-5000*escaped));setReputation(v=>Math.max(0,v-12*escaped));setNotice("도둑이 출입문으로 달아났습니다! 현금과 평판을 잃었습니다.");setCombo(0);}
        return next;
      });
      if(rushUntil>0&&ticks>=rushUntil){setRushActive(false);rushUntil=0;}
      if(ticks%52===0){rushUntil=ticks+18;setRushActive(true);setNotice("퇴근 시간 러시! 손님이 몰려옵니다. 계산대를 비우세요!");}
      if(ticks%34===0&&!expiredItemRef.current){
        const item=ITEMS[Math.floor(Math.random()*ITEMS.length)];
        expiredItemRef.current=item.id;expiryUntil=ticks+18;setExpiredItemId(item.id);
        setNotice(item.name+" 유통기한 임박! 진열대에서 회수하세요.");
      }
      if(expiredItemRef.current&&ticks>=expiryUntil){
        expiredItemRef.current=null;setExpiredItemId(null);
        setReputation(v=>Math.max(0,v-4));setNotice("유통기한 지난 상품을 놓쳤습니다. 평판 -4");
      }
      if(ticks%39===0){
        setCustomers(prev=>{
          if(prev.length>=5||prev.some(c=>c.step==="theft"))return prev;
          const item=ITEMS[Math.floor(Math.random()*ITEMS.length)],id=nextId.current++;
          return [...prev,{id,itemId:item.id,step:"theft",age:0,name:"수상한 손님",difficult:false,dialogue:"어? 저 손님 물건을 들고 그냥 나가는데?!"}];
        });
        setNotice("수상한 손님이 물건을 들고 도망치려 합니다! 가까이 가서 E / 상호작용으로 잡으세요.");
      }
      const interval=rushUntil>ticks?5:11;
      if(ticks%interval===1)spawnCustomer();
    },1000);
    return()=>clearInterval(timerRef.current);
  },[open,spawnCustomer]);

  const activeCustomer=customers.find(c=>c.step==="checkout");
  const talkingCustomer=customers.find(c=>c.step==="theft")||activeCustomer||customers[0];
  const activeItem=activeCustomer?ITEMS.find(i=>i.id===activeCustomer.itemId):null;
  const talkingItem=talkingCustomer?ITEMS.find(i=>i.id===talkingCustomer.itemId):null;
  const isScanned=!!(activeCustomer&&scanned.includes(activeCustomer.id));
  const scanAtRegister=()=>{if(!activeCustomer){setNotice("아직 계산할 손님이 없습니다.");return;}if((stock[activeCustomer.itemId]||0)<=0){setNotice("재고가 없어서 손님이 항의하고 있습니다.");setLastDialogue("이거 없으면 어떡해요?!");return;}if(isScanned){setNotice("이미 바코드를 찍었습니다. 결제를 진행하세요.");return;}setScanned(v=>[...v,activeCustomer.id]);setCashGiven(String(Math.ceil(activeItem.price/5000)*5000));setNotice(activeItem.name+" 바코드 인식 완료! 현금을 받고 거스름돈을 계산하세요.");};
  const payCustomer=()=>{if(!activeCustomer||!isScanned)return;const total=activeItem.price+(bagOption?100:0);const given=Number(cashGiven)||0;if(given<total){setNotice("받은 현금이 부족합니다.");return;}const change=given-total;setCash(c=>c+total);setRevenue(r=>r+total-activeItem.cost-(bagOption?35:0));setSales(s=>s+total);setStock(s=>({...s,[activeItem.id]:Math.max(0,s[activeItem.id]-1)}));setCombo(v=>v+1);setReputation(v=>Math.min(100,v+(activeCustomer.age<22?2:0)));setCustomers(prev=>prev.filter(c=>c.id!==activeCustomer.id));setScanned(v=>v.filter(id=>id!==activeCustomer.id));setCounterAccess(false);setLastDialogue(activeCustomer.difficult?"흥, 다음엔 더 잘해요.":"감사합니다!");if(activeCustomer.difficult&&Math.random()<0.45){setNotice("진상 손님이 별점 테러를 예고했습니다. 그래도 결제는 완료!");}else if(activeCustomer.age<18){setNotice("빠른 계산 성공! 콤보 x"+(combo+1)+" · 평판 상승");}setNotice("결제 완료 · 거스름돈 "+money(change)+(bagOption?" · 봉투 포함":" · 봉투 없음"));setCashGiven("5000");};

  const addToCart=(item)=>{setNotice(item.name+" 상품을 집어 들었습니다. 계산대에서 바코드를 찍으세요.");};
  const startOpen=()=>{setOpen(true);setMode("store");setNotice("영업을 시작했습니다. 손님이 들어오고 있습니다.");};
  const closeDay=()=>{
    setOpen(false);
    const profit=revenue;
    setNotice("영업 종료! 오늘 매출 "+money(sales)+" · 현재 보유 현금 "+money(cash)+".");
    setDay(d=>d+1);setSales(0);setRevenue(0);setCustomers([]);setCounterAccess(false);setMode("store");
  };
  const checkout=payCustomer;
  const placeOrder=()=>{
    const entries=Object.entries(order).filter(([,v])=>Number(v)>0);
    if(!entries.length){setNotice("발주할 상품 수량을 입력하세요.");return;}
    const total=entries.reduce((sum,[id,n])=>sum+ITEMS.find(i=>i.id===id).cost*Number(n),0);
    if(total>cash){setNotice("보유 현금이 부족합니다.");return;}
    setCash(c=>c-total);
    setBackroom(b=>{const next={...b};entries.forEach(([id,n])=>next[id]+=Number(n));return next;});
    setOrder({});setNotice("발주한 상품이 창고에 입고되었습니다.");
  };
  const catchThief=(id)=>{setCustomers(prev=>prev.filter(c=>c.id!==id));setCash(v=>v+2500);setReputation(v=>Math.min(100,v+5));setCombo(v=>v+1);setNotice("도둑 검거 성공! 물건을 되찾고 보상 2,500원을 받았습니다.");};
  const restock=()=>{
    if(!heldItem){setNotice("포스기 창고 탭에서 상품을 꺼내세요.");return;}
    if(backroom[heldItem.id]<=0){setNotice("창고 재고가 없습니다.");setHeldItem(null);return;}
    setBackroom(b=>({...b,[heldItem.id]:b[heldItem.id]-1}));
    setStock(s=>({...s,[heldItem.id]:s[heldItem.id]+1}));
    setNotice(heldItem.name+" 상품을 진열대에 진열했습니다.");setHeldItem(null);
  };
  const totalStock=Object.values(stock).reduce((a,b)=>a+b,0);
  const orderTotal=Object.entries(order).reduce((s,[id,n])=>s+(ITEMS.find(i=>i.id===id)?.cost||0)*(Number(n)||0),0);
  return <div className="game-shell immersive">
    <div className="immersive-hud"><div className="brand"><span className="brand-mark">M</span><div><strong>MINI MART</strong><small>DAY {String(day).padStart(2,"0")}</small></div></div><div className="hud-money"><small>보유 현금</small><b>{money(cash)}</b></div><div className={open?"status live":"status"}><i/>{open?"영업 중":"영업 준비"}</div></div>
    <main className="immersive-world">
      <StoreScene onSelect={item=>setSelected(item)} onNearCounter={()=>{setCounterAccess(true);if(activeCustomer)scanAtRegister();else setPosOpen(true);}} onCatchThief={catchThief} onStockShelf={()=>{if(expiredItemRef.current){const id=expiredItemRef.current;const item=ITEMS.find(i=>i.id===id);sceneApi?.removeProduct?.(id);expiredItemRef.current=null;setExpiredItemId(null);setStock(s=>({...s,[id]:Math.max(0,s[id]-1)}));setReputation(v=>Math.min(100,v+3));setNotice((item?.name||"상품")+" 회수 완료! 유통기한 사고를 막았습니다.");}else if(heldItem){if(sceneApi?.placeProduct?.(heldItem)!==false)restock();else setNotice("해당 상품 진열 칸이 가득 찼습니다.");}else setNotice("창고 상품을 진열하거나 유통기한 임박 상품을 회수하세요.");}} stock={stock} customers={customers} heldItem={heldItem} onSceneReady={setSceneApi}/>
      <div className="view-top"><span className="location-tag">● MINI MART · 매장</span><span className="time-tag">{open?"OPEN":"CLOSED"} · DAY {day}</span></div><div className="crosshair">＋</div>
      <div className="world-bottom"><div className="world-hint">{expiredItemId?<>유통기한 임박 상품 회수 · 진열대 앞에서 상호작용</>:heldItem?<><b>{heldItem.name}</b> 들고 있음 · 진열대 앞에서 상호작용</>:"왼쪽 조이스틱 이동 · 오른쪽 드래그 시점 회전"}</div><button className="world-action" onClick={()=>sceneApi?.interact()}>{expiredItemId?"상품 회수":heldItem?"진열하기":activeCustomer?"바코드 찍기":"상호작용"}</button></div>
      {heldItem&&<div className="held-chip"><span style={{background:heldItem.color}}/>{heldItem.name} 들고 있음</div>}
      <div className="hud-customers">손님 {customers.length}명 · 대기 {customers.filter(c=>c.step==="checkout").length}명 · 평판 {reputation} · 콤보 x{combo}</div>
      {(expiredItemId||rushActive)&&<div className="event-banner">{expiredItemId?`⚠ ${ITEMS.find(i=>i.id===expiredItemId)?.name} 유통기한 임박 · 진열대 회수`:"🔥 퇴근 시간 러시 · 손님이 몰려옵니다"}</div>}
      {talkingCustomer&&<div className="customer-bubble"><b>{talkingCustomer.name}{talkingCustomer.step==="theft"?" · 도둑":talkingCustomer.difficult?" · 진상 손님":""}</b><span>{talkingCustomer.dialogue}</span><small>{talkingItem?.name} · {talkingItem?money(talkingItem.price):""}</small></div>}
      {activeCustomer&&counterAccess&&<div className="checkout-desk"><div className="checkout-desk-title">계산대 · 바코드 리더기</div>{!isScanned?<><p>{activeCustomer.name}: "이거 계산해주세요."</p><button className="primary" onClick={scanAtRegister}>▤ 바코드 찍기</button></>:<><p>{activeItem?.name} · {money(activeItem?.price||0)} {bagOption?"· 봉투 100원":""}</p><label className="bag-option"><input type="checkbox" checked={bagOption} onChange={e=>setBagOption(e.target.checked)}/> 봉투 구매 (100원)</label><label className="cash-input-label">받은 현금<input inputMode="numeric" type="number" value={cashGiven} onChange={e=>setCashGiven(e.target.value)}/></label><div className="change-line">거스름돈 <b>{money(Math.max(0,(Number(cashGiven)||0)-(activeItem?.price||0)-(bagOption?100:0)))}</b></div><button className="primary" onClick={payCustomer}>현금 받고 결제 완료</button></>}</div>}
      {!open&&<div className="closed-overlay"><div className="closed-card"><span className="eyebrow">MINI MART · DAY {day}</span><h1>매장을 준비하세요.</h1><p>포스기에서 상품을 발주하고 창고에서 꺼내 직접 진열하세요.</p><button className="primary large" onClick={()=>setPosOpen(true)}>포스기 열기 <span>→</span></button><button className="secondary start-open" onClick={startOpen}>영업 시작</button></div></div>}
    </main>
    {posOpen&&<div className="pos-backdrop" onClick={e=>{if(e.target===e.currentTarget)setPosOpen(false);}}><section className="pos-window">
      <header className="pos-header"><div><small>MINI MART · POS SYSTEM</small><h2>매장 관리 시스템</h2></div><button className="pos-close" onClick={()=>setPosOpen(false)}>×</button></header>
      <div className="pos-tabs"><button className={mode==="store"?"active":""} onClick={()=>setMode("store")}>매출</button><button className={mode==="inventory"?"active":""} onClick={()=>setMode("inventory")}>창고</button><button className={mode==="order"?"active":""} onClick={()=>setMode("order")}>발주</button></div>
      <div className="pos-content">
        {mode==="store"&&<><div className="pos-summary"><div><small>보유 현금</small><b>{money(cash)}</b></div><div><small>오늘 매출</small><b>{money(sales)}</b></div><div><small>오늘 이익</small><b>{money(revenue)}</b></div></div><h3>영업 현황 <span>{customers.length}명 방문</span></h3><div className="pos-empty">손님 계산은 매장 계산대에서 직접 진행하세요. 상품을 스캐너에 찍고 현금을 받아야 매출로 기록됩니다.</div><div className="pos-actions"><button className="secondary" onClick={()=>{setOpen(v=>!v);setNotice(open?"영업을 일시 중지했습니다.":"영업을 재개했습니다.");}}>{open?"영업 일시 중지":"영업 재개"}</button><button className="secondary" onClick={closeDay}>영업 마감</button></div></>}
        {mode==="inventory"&&<><p className="pos-description">창고에서 상품을 꺼낸 뒤 진열대 앞에서 상호작용하세요. 매장에 직접 진열해야 손님이 구매할 수 있습니다.</p>{ITEMS.map(i=><div className="pos-row" key={i.id}><span className="product-dot" style={{background:i.color}}/><b>{i.name}</b><small>창고 {backroom[i.id]} · 진열 {stock[i.id]}</small><button className="small-button" disabled={backroom[i.id]<=0||!!heldItem} onClick={()=>{setHeldItem(i);setPosOpen(false);setNotice(i.name+" 상품을 들었습니다. 진열대로 이동하세요.");}}>꺼내기</button></div>)}</>}
        {mode==="order"&&<><p className="pos-description">발주한 상품은 창고로 입고됩니다. 진열은 매장에서 직접 해야 합니다.</p>{ITEMS.map(i=><div className="pos-row" key={i.id}><span className="product-dot" style={{background:i.color}}/><b>{i.name}</b><small>{money(i.cost)}</small><input type="number" min="0" max="99" value={order[i.id]||""} placeholder="0" onChange={e=>setOrder(o=>({...o,[i.id]:e.target.value}))}/></div>)}<div className="order-total"><span>발주 금액</span><b>{money(orderTotal)}</b></div><button className="primary full" onClick={placeOrder}>발주 및 창고 입고</button></>}
      </div><footer className="pos-footer"><span>창고 {Object.values(backroom).reduce((a,b)=>a+b,0)}개</span><span>진열 {totalStock}개</span><button className="primary" onClick={()=>setPosOpen(false)}>매장으로 돌아가기</button></footer>
    </section></div>}
    {selected&&!posOpen&&<div className="item-inspect"><div className="selected-swatch" style={{background:selected.color}}/><div><small>바라보는 상품</small><b>{selected.name}</b><span>{money(selected.price)}</span></div><button className="pos-close" onClick={()=>setSelected(null)}>×</button></div>}
    <div className="notice-toast">{notice}</div>
  </div>;
}
