"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import * as THREE from "three";
import {
  Sparkles,
  Trophy,
  RotateCcw,
  Play,
  Gift,
  Star,
  Award,
  ShieldAlert,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useNocturiaExtras, addXp } from "@/lib/nocturia-extras";
import confetti from "canvas-confetti";

interface WinterHoliday3DGameProps {
  onClose?: () => void;
}

export function WinterHoliday3DGame({ onClose }: WinterHoliday3DGameProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const extras = useNocturiaExtras();

  const [gameState, setGameState] = useState<"menu" | "playing" | "gameover" | "victory">("menu");
  const [score, setScore] = useState(0);
  const [highScore, setHighScore] = useState(0);
  const [timeLeft, setTimeLeft] = useState(60);
  const [lives, setLives] = useState(3);
  const [combo, setCombo] = useState(1);
  const [soundEnabled, setSoundEnabled] = useState(true);

  const gameStateRef = useRef(gameState);
  gameStateRef.current = gameState;

  const scoreRef = useRef(score);
  scoreRef.current = score;

  const livesRef = useRef(lives);
  livesRef.current = lives;

  useEffect(() => {
    const saved = localStorage.getItem("nocturia:winter_3d_highscore");
    if (saved) setHighScore(Number(saved));
  }, []);

  const startGame = () => {
    setScore(0);
    setTimeLeft(60);
    setLives(3);
    setCombo(1);
    setGameState("playing");
  };

  useEffect(() => {
    if (gameState !== "playing") return;

    const timerId = setInterval(() => {
      setTimeLeft((t) => {
        if (t <= 1) {
          clearInterval(timerId);
          setGameState("gameover");
          return 0;
        }
        return t - 1;
      });
    }, 1000);

    return () => clearInterval(timerId);
  }, [gameState]);

  // Three.js scene setup
  useEffect(() => {
    if (!containerRef.current || gameState !== "playing") return;

    const container = containerRef.current;
    const width = container.clientWidth;
    const height = container.clientHeight;

    // Renderer
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    container.appendChild(renderer.domElement);

    // Scene & Camera
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0a0f1d);
    scene.fog = new THREE.FogExp2(0x0a0f1d, 0.035);

    const camera = new THREE.PerspectiveCamera(60, width / height, 0.1, 1000);
    camera.position.set(0, 6, 14);
    camera.lookAt(0, 1, 0);

    // Lighting
    const ambientLight = new THREE.AmbientLight(0xdbeafe, 0.8);
    scene.add(ambientLight);

    const dirLight = new THREE.DirectionalLight(0xffffff, 1.2);
    dirLight.position.set(10, 20, 10);
    dirLight.castShadow = true;
    scene.add(dirLight);

    const pointLight = new THREE.PointLight(0x38bdf8, 3, 25);
    pointLight.position.set(0, 8, 5);
    scene.add(pointLight);

    // Winter Ground (Snow Plane)
    const planeGeo = new THREE.PlaneGeometry(60, 60, 32, 32);
    const planeMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.8,
      metalness: 0.2,
    });
    const plane = new THREE.Mesh(planeGeo, planeMat);
    plane.rotation.x = -Math.PI / 2;
    plane.position.y = -2;
    plane.receiveShadow = true;
    scene.add(plane);

    // Falling Snow Particles
    const snowCount = 400;
    const snowGeo = new THREE.BufferGeometry();
    const snowPositions = new Float32Array(snowCount * 3);
    for (let i = 0; i < snowCount * 3; i += 3) {
      snowPositions[i] = (Math.random() - 0.5) * 40;
      snowPositions[i + 1] = Math.random() * 25;
      snowPositions[i + 2] = (Math.random() - 0.5) * 40;
    }
    snowGeo.setAttribute("position", new THREE.BufferAttribute(snowPositions, 3));
    const snowMat = new THREE.PointsMaterial({
      color: 0xffffff,
      size: 0.25,
      transparent: true,
      opacity: 0.8,
    });
    const snowParticles = new THREE.Points(snowGeo, snowMat);
    scene.add(snowParticles);

    // Player Sledge / Catcher Basket
    const sledgeGroup = new THREE.Group();
    const basketGeo = new THREE.BoxGeometry(3, 1.2, 2);
    const basketMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      roughness: 0.3,
      metalness: 0.5,
    });
    const basketMesh = new THREE.Mesh(basketGeo, basketMat);
    basketMesh.castShadow = true;
    sledgeGroup.add(basketMesh);

    // Glowing holiday rails on sledge
    const railGeo = new THREE.CylinderGeometry(0.08, 0.08, 3.2, 8);
    const railMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.8 });
    const rail1 = new THREE.Mesh(railGeo, railMat);
    rail1.rotation.z = Math.PI / 2;
    rail1.position.set(0, -0.6, 1.1);
    sledgeGroup.add(rail1);

    const rail2 = rail1.clone();
    rail2.position.set(0, -0.6, -1.1);
    sledgeGroup.add(rail2);

    sledgeGroup.position.set(0, -1, 0);
    scene.add(sledgeGroup);

    // Falling Collectibles (Gifts & Stars & Coal)
    interface Collectible {
      mesh: THREE.Mesh;
      type: "gift" | "star" | "coal";
      speed: number;
      rotSpeedX: number;
      rotSpeedY: number;
    }

    const items: Collectible[] = [];

    const createItem = () => {
      const rand = Math.random();
      let type: "gift" | "star" | "coal" = "gift";
      let color = 0x3b82f6;

      if (rand < 0.5) {
        type = "gift";
        color = Math.random() > 0.5 ? 0xec4899 : 0x8b5cf6;
      } else if (rand < 0.8) {
        type = "star";
        color = 0xfbbf24;
      } else {
        type = "coal";
        color = 0x334155;
      }

      let geo: THREE.BufferGeometry = new THREE.BoxGeometry(1, 1, 1);
      if (type === "star") {
        geo = new THREE.OctahedronGeometry(0.8, 0);
      } else if (type === "coal") {
        geo = new THREE.DodecahedronGeometry(0.9, 0);
      }

      const mat = new THREE.MeshStandardMaterial({
        color,
        roughness: type === "star" ? 0.1 : 0.4,
        metalness: type === "star" ? 0.9 : 0.3,
        emissive: type === "star" ? 0xf59e0b : 0x000000,
        emissiveIntensity: type === "star" ? 0.6 : 0,
      });

      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set((Math.random() - 0.5) * 16, 16, (Math.random() - 0.5) * 6);
      mesh.castShadow = true;
      scene.add(mesh);

      items.push({
        mesh,
        type,
        speed: 0.08 + Math.random() * 0.09,
        rotSpeedX: (Math.random() - 0.5) * 0.05,
        rotSpeedY: (Math.random() - 0.5) * 0.05,
      });
    };

    // Controls
    let playerX = 0;
    const targetXRef = { current: 0 };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") {
        targetXRef.current = Math.max(-7.5, targetXRef.current - 0.8);
      }
      if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") {
        targetXRef.current = Math.min(7.5, targetXRef.current + 0.8);
      }
    };

    const handleMouseMove = (e: MouseEvent) => {
      const rect = container.getBoundingClientRect();
      const xNorm = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      targetXRef.current = xNorm * 7.5;
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (!e.touches[0]) return;
      const rect = container.getBoundingClientRect();
      const xNorm = ((e.touches[0].clientX - rect.left) / rect.width) * 2 - 1;
      targetXRef.current = xNorm * 7.5;
    };

    window.addEventListener("keydown", handleKeyDown);
    container.addEventListener("mousemove", handleMouseMove);
    container.addEventListener("touchmove", handleTouchMove);

    let spawnCounter = 0;
    let animId: number;

    const animate = () => {
      if (gameStateRef.current !== "playing") return;
      animId = requestAnimationFrame(animate);

      // Smooth player movement
      playerX += (targetXRef.current - playerX) * 0.15;
      sledgeGroup.position.x = playerX;

      // Snowfall animation
      const positions = snowGeo.attributes["position"]!.array as Float32Array;
      for (let i = 1; i < positions.length; i += 3) {
        positions[i] -= 0.06;
        if (positions[i] < -2) positions[i] = 22;
      }
      snowGeo.attributes["position"]!.needsUpdate = true;

      // Spawn items
      spawnCounter++;
      if (spawnCounter % 35 === 0) {
        createItem();
      }

      // Update collectibles
      for (let i = items.length - 1; i >= 0; i--) {
        const item = items[i];
        if (!item) continue;
        item.mesh.position.y -= item.speed;
        item.mesh.rotation.x += item.rotSpeedX;
        item.mesh.rotation.y += item.rotSpeedY;

        // Collision check with player basket
        const dist = Math.abs(item.mesh.position.x - sledgeGroup.position.x);
        if (item.mesh.position.y <= -0.5 && item.mesh.position.y >= -1.5 && dist < 2.0) {
          // Caught!
          if (item.type === "gift") {
            setScore((s) => {
              const next = s + 100 * combo;
              if (next > highScore) {
                setHighScore(next);
                localStorage.setItem("nocturia:winter_3d_highscore", String(next));
              }
              return next;
            });
          } else if (item.type === "star") {
            setScore((s) => {
              const next = s + 300 * combo;
              if (next > highScore) {
                setHighScore(next);
                localStorage.setItem("nocturia:winter_3d_highscore", String(next));
              }
              return next;
            });
            setCombo((c) => Math.min(5, c + 1));
          } else if (item.type === "coal") {
            setLives((l) => {
              const next = l - 1;
              if (next <= 0) {
                setGameState("gameover");
              }
              return next;
            });
            setCombo(1);
          }

          scene.remove(item.mesh);
          items.splice(i, 1);
          continue;
        }

        // Remove if fallen past ground
        if (item.mesh.position.y < -3) {
          scene.remove(item.mesh);
          items.splice(i, 1);
        }
      }

      renderer.render(scene, camera);
    };

    animId = requestAnimationFrame(animate);

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };

    window.addEventListener("resize", handleResize);

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener("keydown", handleKeyDown);
      container.removeEventListener("mousemove", handleMouseMove);
      container.removeEventListener("touchmove", handleTouchMove);
      window.removeEventListener("resize", handleResize);
      renderer.dispose();
      if (container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [gameState, highScore, combo]);

  // Handle gameover / victory XP reward
  useEffect(() => {
    if (gameState === "gameover" || gameState === "victory") {
      const earnedXp = Math.round(score / 10);
      addXp(earnedXp);
      if (score > 1000) {
        confetti({ particleCount: 100, spread: 70, origin: { y: 0.6 } });
      }
    }
  }, [gameState, score]);

  return (
    <div className="relative w-full h-[620px] rounded-2xl overflow-hidden bg-slate-950 border border-cyan-500/30 shadow-2xl flex flex-col">
      {/* Top HUD Bar */}
      <div className="absolute top-0 left-0 right-0 z-20 flex items-center justify-between p-4 bg-slate-900/80 backdrop-blur-md border-b border-white/10 text-white">
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-500/20 border border-cyan-500/40 text-cyan-300 font-bold text-sm">
            <Trophy className="w-4 h-4 text-amber-400" />
            <span>Score : {score}</span>
          </div>
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-pink-500/20 border border-pink-500/40 text-pink-300 font-bold text-sm">
            <Sparkles className="w-4 h-4 text-pink-400" />
            <span>Combo : x{combo}</span>
          </div>
        </div>

        <div className="flex items-center gap-4">
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500/20 border border-amber-500/40 text-amber-300 font-bold text-sm">
            <span>⏱️ {timeLeft}s</span>
          </div>
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-500/20 border border-red-500/40 text-red-300 font-bold text-sm">
            <span>❤️ {lives}</span>
          </div>
        </div>
      </div>

      {/* 3D Canvas Container */}
      <div ref={containerRef} className="flex-1 w-full h-full cursor-ew-resize" />

      {/* Menu Overlay */}
      {gameState === "menu" && (
        <div className="absolute inset-0 z-30 bg-slate-950/90 backdrop-blur-md flex flex-col items-center justify-center p-6 text-center">
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-cyan-500/20 border border-cyan-500/40 text-cyan-300 font-semibold text-xs mb-4">
            <Sparkles className="w-3.5 h-3.5" /> Événement Spécial 3D · Fin d'Année
          </div>
          <h2 className="text-4xl font-black text-transparent bg-clip-text bg-gradient-to-r from-cyan-400 via-pink-400 to-amber-400 mb-3">
            Nocturia Winter Wonderland 3D
          </h2>
          <p className="text-slate-300 max-w-md text-sm mb-8 leading-relaxed">
            Pilotez le traîneau magique dans ce décor 3D enneigé. Attrapez les cadeaux et les
            étoiles dorées d'anime, tout en évitant les blocs de charbon !
          </p>

          <div className="flex items-center gap-4">
            <button
              onClick={startGame}
              className="px-8 py-3.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white font-bold shadow-lg shadow-cyan-500/30 transition-all flex items-center gap-2.5"
            >
              <Play className="w-5 h-5 fill-current" /> Lancer l'Événement 3D
            </button>
            {onClose && (
              <button
                onClick={onClose}
                className="px-6 py-3.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold transition-all"
              >
                Retour
              </button>
            )}
          </div>

          <div className="mt-8 text-xs text-slate-400 flex items-center gap-6">
            <span>⬅️ ➡️ Touches Flèches / Souris pour bouger</span>
            <span>⭐ +300 pts & Bonus Combo</span>
          </div>
        </div>
      )}

      {/* Game Over / Victory Overlay */}
      {(gameState === "gameover" || gameState === "victory") && (
        <div className="absolute inset-0 z-30 bg-slate-950/90 backdrop-blur-md flex flex-col items-center justify-center p-6 text-center">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-cyan-500/20 to-pink-500/20 border border-cyan-500/40 flex items-center justify-center mb-4 text-cyan-400">
            <Trophy className="w-8 h-8 text-amber-400 animate-bounce" />
          </div>

          <h2 className="text-3xl font-black text-white mb-2">
            {score >= 2000 ? "🌟 Triomphe Hivernal !" : "❄️ Fin de Partie !"}
          </h2>
          <p className="text-slate-300 text-sm mb-6">
            Vous avez récolté{" "}
            <span className="text-cyan-400 font-bold text-lg">{score} points</span> lors de cet
            événement de fin d'année.
          </p>

          <div className="grid grid-cols-2 gap-4 w-full max-w-xs mb-8">
            <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 text-center">
              <span className="block text-xs text-slate-400 mb-1">Meilleur Score</span>
              <span className="text-lg font-bold text-amber-400">{highScore}</span>
            </div>
            <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 text-center">
              <span className="block text-xs text-slate-400 mb-1">XP Gagné</span>
              <span className="text-lg font-bold text-pink-400">+{Math.round(score / 10)} XP</span>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <button
              onClick={startGame}
              className="px-8 py-3.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white font-bold shadow-lg shadow-cyan-500/30 transition-all flex items-center gap-2"
            >
              <RotateCcw className="w-5 h-5" /> Rejouer l'Événement
            </button>
            {onClose && (
              <button
                onClick={onClose}
                className="px-6 py-3.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold transition-all"
              >
                Fermer
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
