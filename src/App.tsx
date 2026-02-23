/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Shield, Target, Trophy, RotateCcw, Languages, Info } from 'lucide-react';

// --- Types & Constants ---

type Language = 'zh' | 'en';

interface Point {
  x: number;
  y: number;
}

interface Entity {
  id: string;
  x: number;
  y: number;
}

interface EnemyRocket extends Entity {
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  progress: number;
  speed: number;
}

interface InterceptorMissile extends Entity {
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  progress: number;
  speed: number;
  batteryIndex: number;
}

interface Explosion extends Entity {
  radius: number;
  maxRadius: number;
  growthRate: number;
  isExpanding: boolean;
}

interface City extends Entity {
  isDestroyed: boolean;
}

interface Battery extends Entity {
  ammo: number;
  maxAmmo: number;
  isDestroyed: boolean;
}

const GAME_WIDTH = 800;
const GAME_HEIGHT = 600;
const ROCKET_SCORE = 20;

const TRANSLATIONS = {
  zh: {
    title: 'henry新星防御',
    score: '得分',
    wave: '波次',
    lose: '防御失败',
    playAgain: '再玩一次',
    start: '开始游戏',
    instructions: '点击屏幕发射拦截导弹，摧毁落下的火箭。保护你的城市和炮台！',
    waveClear: '波次完成！敌军正在集结',
  },
  en: {
    title: 'Henry Nova Defense',
    score: 'Score',
    wave: 'Wave',
    lose: 'Defense Failed',
    playAgain: 'Play Again',
    start: 'Start Game',
    instructions: 'Click screen to fire interceptors. Destroy falling rockets. Protect your cities and batteries!',
    waveClear: 'Wave Clear! Enemy regrouping',
  }
};

// --- Helper Functions ---

const getDistance = (p1: Point, p2: Point) => {
  return Math.sqrt(Math.pow(p2.x - p1.x, 2) + Math.pow(p2.y - p1.y, 2));
};

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  
  // Game State
  const [gameState, setGameState] = useState<'start' | 'playing' | 'win' | 'lose'>('start');
  const [score, setScore] = useState(0);
  const [wave, setWave] = useState(1);
  const [lang, setLang] = useState<Language>('zh');
  const [scale, setScale] = useState(1);
  const [showWaveClear, setShowWaveClear] = useState(false);

  // Game Entities (Refs for performance in game loop)
  const enemiesRef = useRef<EnemyRocket[]>([]);
  const interceptorsRef = useRef<InterceptorMissile[]>([]);
  const explosionsRef = useRef<Explosion[]>([]);
  const citiesRef = useRef<City[]>([]);
  const batteriesRef = useRef<Battery[]>([]);
  const lastTimeRef = useRef<number>(0);
  const spawnTimerRef = useRef<number>(0);

  // Initialize Game
  const initGame = useCallback(() => {
    setScore(0);
    setWave(1);
    setShowWaveClear(false);
    enemiesRef.current = [];
    interceptorsRef.current = [];
    explosionsRef.current = [];
    
    // 6 Cities
    const cities: City[] = [];
    const citySpacing = GAME_WIDTH / 9;
    [1, 2, 3, 5, 6, 7].forEach((i) => {
      cities.push({
        id: `city-${i}`,
        x: i * citySpacing,
        y: GAME_HEIGHT - 30,
        isDestroyed: false,
      });
    });
    citiesRef.current = cities;

    // 3 Batteries
    batteriesRef.current = [
      { id: 'bat-0', x: 40, y: GAME_HEIGHT - 40, ammo: 999, maxAmmo: 999, isDestroyed: false },
      { id: 'bat-1', x: GAME_WIDTH / 2, y: GAME_HEIGHT - 40, ammo: 999, maxAmmo: 999, isDestroyed: false },
      { id: 'bat-2', x: GAME_WIDTH - 40, y: GAME_HEIGHT - 40, ammo: 999, maxAmmo: 999, isDestroyed: false },
    ];
    
    setGameState('playing');
  }, []);

  // Handle Resize
  useEffect(() => {
    const handleResize = () => {
      if (containerRef.current) {
        const { clientWidth, clientHeight } = containerRef.current;
        const s = Math.min(clientWidth / GAME_WIDTH, clientHeight / GAME_HEIGHT);
        setScale(s);
      }
    };
    window.addEventListener('resize', handleResize);
    handleResize();
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Game Loop
  useEffect(() => {
    if (gameState !== 'playing') return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const loop = (time: number) => {
      const dt = (time - lastTimeRef.current) / 1000;
      lastTimeRef.current = time;

      update(dt);
      draw(ctx);

      if (gameState === 'playing') {
        requestAnimationFrame(loop);
      }
    };

    const update = (dt: number) => {
      // Spawn Enemies
      spawnTimerRef.current += dt;
      // First wave interval starts at 1.5s, then scales with wave and score
      const baseSpawnInterval = 1.5 - Math.min(1.0, score / 5000);
      const waveMultiplier = Math.pow(1.12, wave - 1);
      const spawnRate = Math.max(0.15, baseSpawnInterval / waveMultiplier);

      if (spawnTimerRef.current > spawnRate) {
        spawnTimerRef.current = 0;
        const startX = Math.random() * GAME_WIDTH;
        const targets = [...citiesRef.current.filter(c => !c.isDestroyed), ...batteriesRef.current.filter(b => !b.isDestroyed)];
        if (targets.length > 0) {
          const target = targets[Math.floor(Math.random() * targets.length)];
          enemiesRef.current.push({
            id: Math.random().toString(),
            startX,
            startY: 0,
            x: startX,
            y: 0,
            targetX: target.x,
            targetY: target.y,
            progress: 0,
            // Speed reduced to 60%
            speed: (0.05 + Math.random() * 0.05 + (score / 20000)) * 0.6,
          });
        }
      }

      // Update Enemies
      enemiesRef.current.forEach((enemy, index) => {
        enemy.progress += enemy.speed * dt * 10;
        enemy.x = enemy.startX + (enemy.targetX - enemy.startX) * enemy.progress;
        enemy.y = enemy.startY + (enemy.targetY - enemy.startY) * enemy.progress;

        if (enemy.progress >= 1) {
          // Hit target
          explosionsRef.current.push({
            id: Math.random().toString(),
            x: enemy.targetX,
            y: enemy.targetY,
            radius: 0,
            maxRadius: 30,
            growthRate: 100,
            isExpanding: true,
          });
          
          // Check what was hit
          const city = citiesRef.current.find(c => c.x === enemy.targetX && c.y === enemy.targetY);
          if (city) city.isDestroyed = true;
          
          const battery = batteriesRef.current.find(b => b.x === enemy.targetX && b.y === enemy.targetY);
          if (battery) battery.isDestroyed = true;

          enemiesRef.current.splice(index, 1);
        }
      });

      // Update Interceptors
      interceptorsRef.current.forEach((missile, index) => {
        missile.progress += missile.speed * dt * 10;
        missile.x = missile.startX + (missile.targetX - missile.startX) * missile.progress;
        missile.y = missile.startY + (missile.targetY - missile.startY) * missile.progress;

        if (missile.progress >= 1) {
          explosionsRef.current.push({
            id: Math.random().toString(),
            x: missile.targetX,
            y: missile.targetY,
            radius: 0,
            maxRadius: 40,
            growthRate: 80,
            isExpanding: true,
          });
          interceptorsRef.current.splice(index, 1);
        }
      });

      // Update Explosions
      explosionsRef.current.forEach((exp, index) => {
        if (exp.isExpanding) {
          exp.radius += exp.growthRate * dt;
          if (exp.radius >= exp.maxRadius) {
            exp.isExpanding = false;
          }
        } else {
          exp.radius -= exp.growthRate * 0.5 * dt;
          if (exp.radius <= 0) {
            explosionsRef.current.splice(index, 1);
          }
        }

        // Check collision with enemies
        enemiesRef.current.forEach((enemy, eIdx) => {
          if (getDistance(exp, enemy) < exp.radius) {
            enemiesRef.current.splice(eIdx, 1);
            setScore(prev => {
              const newScore = prev + ROCKET_SCORE;
              
              // New Wave Logic: 80, 160, 320, 640...
              const currentWaveThreshold = 80 * Math.pow(2, wave - 1);
              if (newScore >= currentWaveThreshold) {
                setWave(w => w + 1);
                setShowWaveClear(true);
                setTimeout(() => setShowWaveClear(false), 2000);
              }

              return newScore;
            });
          }
        });
      });

      // Check Lose Condition
      if (batteriesRef.current.every(b => b.isDestroyed)) {
        setGameState('lose');
      }
    };

    const draw = (ctx: CanvasRenderingContext2D) => {
      ctx.clearRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

      // Background
      ctx.fillStyle = '#0a0a0f';
      ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

      // Draw Cities
      citiesRef.current.forEach(city => {
        if (!city.isDestroyed) {
          ctx.fillStyle = '#4ade80';
          ctx.fillRect(city.x - 15, city.y - 10, 30, 20);
          ctx.fillStyle = '#22c55e';
          ctx.fillRect(city.x - 10, city.y - 15, 20, 5);
        } else {
          ctx.fillStyle = '#454545';
          ctx.fillRect(city.x - 15, city.y - 2, 30, 4);
        }
      });

      // Draw Batteries
      batteriesRef.current.forEach(bat => {
        if (!bat.isDestroyed) {
          ctx.fillStyle = '#60a5fa';
          ctx.beginPath();
          ctx.moveTo(bat.x - 20, bat.y + 10);
          ctx.lineTo(bat.x + 20, bat.y + 10);
          ctx.lineTo(bat.x, bat.y - 20);
          ctx.closePath();
          ctx.fill();
        } else {
          ctx.fillStyle = '#454545';
          ctx.beginPath();
          ctx.moveTo(bat.x - 20, bat.y + 10);
          ctx.lineTo(bat.x + 20, bat.y + 10);
          ctx.lineTo(bat.x, bat.y);
          ctx.closePath();
          ctx.fill();
        }
      });

      // Draw Enemies
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 1;
      enemiesRef.current.forEach(enemy => {
        ctx.beginPath();
        ctx.moveTo(enemy.startX, enemy.startY);
        ctx.lineTo(enemy.x, enemy.y);
        ctx.stroke();
        
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(enemy.x - 24, enemy.y - 24, 48, 48);
      });

      // Draw Interceptors
      ctx.strokeStyle = '#60a5fa';
      interceptorsRef.current.forEach(missile => {
        ctx.beginPath();
        ctx.moveTo(missile.startX, missile.startY);
        ctx.lineTo(missile.x, missile.y);
        ctx.stroke();
        
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(missile.x - 3, missile.y - 3, 6, 6);
      });

      // Draw Explosions
      explosionsRef.current.forEach(exp => {
        const gradient = ctx.createRadialGradient(exp.x, exp.y, 0, exp.x, exp.y, exp.radius);
        gradient.addColorStop(0, 'rgba(255, 255, 255, 0.8)');
        gradient.addColorStop(0.4, 'rgba(251, 191, 36, 0.6)');
        gradient.addColorStop(1, 'rgba(239, 68, 68, 0)');
        
        ctx.fillStyle = gradient;
        ctx.beginPath();
        ctx.arc(exp.x, exp.y, exp.radius, 0, Math.PI * 2);
        ctx.fill();
      });
    };

    requestAnimationFrame(loop);
  }, [gameState, score]);

  const handleCanvasClick = (e: React.MouseEvent | React.TouchEvent) => {
    if (gameState !== 'playing') return;

    const canvas = canvasRef.current;
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    let clientX, clientY;

    if ('touches' in e) {
      clientX = e.touches[0].clientX;
      clientY = e.touches[0].clientY;
    } else {
      clientX = (e as React.MouseEvent).clientX;
      clientY = (e as React.MouseEvent).clientY;
    }

    const x = (clientX - rect.left) / scale;
    const y = (clientY - rect.top) / scale;

    // Find best battery to fire from
    let bestBattery = -1;
    let minDist = Infinity;

    batteriesRef.current.forEach((bat, index) => {
      if (!bat.isDestroyed && bat.ammo > 0) {
        const d = getDistance({ x, y }, bat);
        if (d < minDist) {
          minDist = d;
          bestBattery = index;
        }
      }
    });

    if (bestBattery !== -1) {
      const bat = batteriesRef.current[bestBattery];
      
      interceptorsRef.current.push({
        id: Math.random().toString(),
        startX: bat.x,
        startY: bat.y,
        x: bat.x,
        y: bat.y,
        targetX: x,
        targetY: y,
        progress: 0,
        speed: 0.2, // Faster than rockets
        batteryIndex: bestBattery,
      });
    }
  };

  const t = TRANSLATIONS[lang];

  return (
    <div className="fixed inset-0 bg-[#050505] flex flex-col items-center justify-center overflow-hidden font-sans text-white">
      {/* Header UI */}
      <div className="absolute top-0 left-0 right-0 p-4 flex justify-between items-center z-10 bg-gradient-to-b from-black/50 to-transparent">
        <div className="flex items-center gap-4">
          <div className="bg-white/10 backdrop-blur-md px-4 py-2 rounded-xl border border-white/10">
            <span className="text-xs uppercase tracking-widest opacity-50 block">{t.score}</span>
            <span className="text-2xl font-mono font-bold text-emerald-400">{score.toString().padStart(4, '0')}</span>
          </div>
          <div className="bg-white/10 backdrop-blur-md px-4 py-2 rounded-xl border border-white/10">
            <span className="text-xs uppercase tracking-widest opacity-50 block">{t.wave}</span>
            <span className="text-2xl font-mono font-bold text-blue-400">{wave}</span>
          </div>
        </div>
        
        <div className="flex items-center gap-2">
          <button 
            onClick={() => setLang(lang === 'zh' ? 'en' : 'zh')}
            className="p-2 rounded-full bg-white/10 hover:bg-white/20 transition-colors border border-white/10"
          >
            <Languages size={20} />
          </button>
        </div>
      </div>

      {/* Game Area */}
      <div 
        ref={containerRef}
        className="relative w-full h-full flex items-center justify-center p-4"
      >
        <div 
          style={{ 
            width: GAME_WIDTH, 
            height: GAME_HEIGHT, 
            transform: `scale(${scale})`,
            transformOrigin: 'center'
          }}
          className="relative bg-[#0a0a0f] shadow-2xl rounded-lg overflow-hidden border border-white/5"
        >
          <canvas
            ref={canvasRef}
            width={GAME_WIDTH}
            height={GAME_HEIGHT}
            onClick={handleCanvasClick}
            onTouchStart={handleCanvasClick}
            className="cursor-crosshair w-full h-full"
          />

          {/* Overlays */}
          <AnimatePresence>
            {showWaveClear && (
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -20 }}
                className="absolute top-1/4 left-0 right-0 flex justify-center pointer-events-none"
              >
                <div className="bg-blue-500/20 backdrop-blur-md border border-blue-500/50 px-6 py-3 rounded-full text-blue-400 font-bold uppercase tracking-widest">
                  {t.waveClear}
                </div>
              </motion.div>
            )}

            {gameState === 'start' && (
              <motion.div 
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="absolute inset-0 bg-black/80 backdrop-blur-sm flex flex-col items-center justify-center p-8 text-center"
              >
                <motion.h1 
                  initial={{ y: -20 }}
                  animate={{ y: 0 }}
                  className="text-6xl font-black mb-4 tracking-tighter uppercase italic text-transparent bg-clip-text bg-gradient-to-r from-blue-400 to-emerald-400"
                >
                  {t.title}
                </motion.h1>
                <p className="max-w-md text-white/60 mb-8 leading-relaxed">
                  {t.instructions}
                </p>
                <button
                  onClick={initGame}
                  className="group relative px-8 py-4 bg-white text-black font-bold rounded-full overflow-hidden transition-all hover:scale-105 active:scale-95"
                >
                  <span className="relative z-10 flex items-center gap-2">
                    <Target size={20} />
                    {t.start}
                  </span>
                  <div className="absolute inset-0 bg-emerald-400 translate-y-full group-hover:translate-y-0 transition-transform duration-300" />
                </button>
              </motion.div>
            )}

            {gameState === 'lose' && (
              <motion.div 
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                className="absolute inset-0 bg-black/90 backdrop-blur-md flex flex-col items-center justify-center p-8 text-center"
              >
                <div className={`mb-6 p-4 rounded-full bg-red-500/20 text-red-400`}>
                  <Shield size={64} className="opacity-50" />
                </div>
                <h2 className={`text-5xl font-black mb-2 uppercase italic text-red-400`}>
                  {t.lose}
                </h2>
                <p className="text-white/40 mb-8 text-xl font-mono">
                  {t.score}: {score}
                </p>
                <button
                  onClick={initGame}
                  className="flex items-center gap-2 px-8 py-4 bg-white text-black font-bold rounded-full hover:bg-emerald-400 transition-colors"
                >
                  <RotateCcw size={20} />
                  {t.playAgain}
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* Footer Info */}
      <div className="absolute bottom-4 left-0 right-0 flex justify-center gap-8 text-[10px] uppercase tracking-[0.2em] text-white/20 pointer-events-none">
        <div className="flex items-center gap-2">
          <div className="w-2 h-2 bg-emerald-400 rounded-full" />
          CITY DEFENSE ACTIVE
        </div>
        <div className="flex items-center gap-2">
          <div className="w-2 h-2 bg-blue-400 rounded-full" />
          RADAR SCANNING
        </div>
        <div className="flex items-center gap-2">
          <div className="w-2 h-2 bg-red-400 rounded-full animate-pulse" />
          THREAT DETECTED
        </div>
      </div>
    </div>
  );
}
