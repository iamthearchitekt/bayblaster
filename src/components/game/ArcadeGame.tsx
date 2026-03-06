
// Electron IPC bridge (injected by preload.ts in packaged app)
declare global {
    interface Window {
        electronAPI?: {
            loadLeaderboard: () => Promise<LeaderboardEntry[]>;
            saveLeaderboard: (data: LeaderboardEntry[]) => Promise<void>;
        };
    }
}

import React, { useEffect, useRef, useState } from 'react';
import { X, ArrowLeft, ArrowRight } from 'lucide-react';
import './ArcadeGame.css';
import enemyOldBaySprite from '../../assets/enemy_oldbay.png';
import enemyCornSprite from '../../assets/enemy_corn.png';
import enemyNattyBohSprite from '../../assets/enemy_nattyboh.png';
import enemyMalletSprite from '../../assets/mallet.png';
import gameBg from '../../assets/bay_bg.png';
import playerAnimGif from '../../assets/CRABBE.gif';
import gameMusic from '../../assets/BAY BLASTER THEME.wav';
import startVideoMp4 from '../../assets/START SCREEN.mp4';
import bubblesVideoMp4 from '../../assets/levelchange-bubbles.mp4';
import stingerVideoMp4 from '../../assets/stinger.mp4';
import tryAgainStingerVideoMp4 from '../../assets/tryagain_stinger.mp4';
import victoryLoopMp4 from '../../assets/victory_loop.mp4';
import greatJobGif from '../../assets/great_job.gif';
import victoryMusicWav from '../../assets/victory_music.wav';
import scoreboardScreenMp4 from '../../assets/scoreboard_screen.mp4';
import laserImg from '../../assets/laser.png';
import floorImg from '../../assets/floor.png';
import paralaxImg from '../../assets/paralax.png';
import gameOverImage from '../../assets/cooked.png';
import gameOverSound from '../../assets/game_over.wav';
import playerShotSound from '../../assets/player_shot.wav';
import spriteDeathSound from '../../assets/sprite_death.wav';
import levelUpSound from '../../assets/new_level.wav';
import startGameSound from '../../assets/start game sound.wav';
import hurtSound from '../../assets/hurt sound.wav';
import tryAgain1 from '../../assets/tryagain.wav';
import tryAgain2 from '../../assets/tryagain2.wav';
import revivedSoundFile from '../../assets/revived-1.wav';
import hunSoundFile from '../../assets/hun.wav';
import oneUpSound from '../../assets/1_up.wav';
import malletSound from '../../assets/mallet_sound.wav';
import powerUpSprite from '../../assets/power_up.png';
import powerUpSoundEffect from '../../assets/powerup_sound.wav';
import tripleShotSoundEffect from '../../assets/tripleshot_sound.wav';
import scoreTalleySound from '../../assets/score_talley.wav';
import finalTalleySound from '../../assets/final_talley.wav';
import wharfRatSprite from '../../assets/wharf_rat.png';
import mainButtonSprite from '../../assets/main_button.png';
import speedFlagSprite from '../../assets/speed_flag.png';

interface Entity {
    x: number;
    y: number;
    width: number;
    height: number;
    color: string;
    vx: number;
    vy: number;
    health?: number;
    type?: 'oldbay' | 'corn' | 'nattyboh' | 'mallet' | 'powerup' | 'wharfrat' | 'speedflag';
}

interface Particle {
    x: number;
    y: number;
    vx: number;
    vy: number;
    life: number;
    maxLife: number;
    color: string;
    size: number;
}

interface Explosion {
    particles: Particle[];
}

interface GameState {
    score: number;
    level: number;
    lives: number;
    meter: number; // 0-100
    isGameOver: boolean;
    isGameStarted: boolean;
    isRestarting: boolean;
    isStingerPlaying: boolean;
    isRestartStingerPlaying: boolean;
    isVictoryPlaying: boolean;
    isLeaderboardPlaying: boolean;
    isEnteringInitials: boolean;
    isTallying: boolean;
    isReadyToTally: boolean;
    currentInitials: string;
    editingInitialIndex: number;
}

export interface LeaderboardEntry {
    initials: string;
    score: number;
    level: number;
}

const DEFAULT_LEADERBOARD: LeaderboardEntry[] = [];

const loadLeaderboard = async (): Promise<LeaderboardEntry[]> => {
    // Use Electron IPC when available (packaged app) — stable across updates
    if (window.electronAPI) {
        try {
            return await window.electronAPI.loadLeaderboard();
        } catch (e) {
            console.warn('Could not load leaderboard via IPC:', e);
        }
        return [];
    }
    // Fallback for dev server
    try {
        const stored = localStorage.getItem('bayBlasterLeaderboard');
        if (stored) {
            const parsed = JSON.parse(stored);
            if (parsed && parsed.length > 0 && parsed[0].initials === 'CPU') {
                localStorage.removeItem('bayBlasterLeaderboard');
                return [];
            }
            return parsed;
        }
    } catch (e) {
        console.warn('Could not load leaderboard from localStorage:', e);
    }
    return [...DEFAULT_LEADERBOARD];
};

const saveLeaderboard = async (entries: LeaderboardEntry[]) => {
    // Use Electron IPC when available (packaged app) — stable across updates
    if (window.electronAPI) {
        try {
            await window.electronAPI.saveLeaderboard(entries);
        } catch (e) {
            console.warn('Could not save leaderboard via IPC:', e);
        }
        return;
    }
    // Fallback for dev server
    try {
        localStorage.setItem('bayBlasterLeaderboard', JSON.stringify(entries));
    } catch (e) {
        console.warn('Could not save leaderboard to localStorage:', e);
    }
};

const PLAYER_SPEED = 10;
const PROJECTILE_SPEED = 12;
const SHOOT_COOLDOWN = 150; // ms
const ENEMY_BASE_SPEED = 1.5;
const CANVAS_WIDTH = 1280;
const CANVAS_HEIGHT = 720;


export const ArcadeGame: React.FC<{ onClose: () => void }> = ({ onClose }) => {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const playerDomRef = useRef<HTMLDivElement>(null);

    const [gameState, setGameState] = useState<GameState>({
        score: 0,
        level: 1,
        lives: 5, // Increased to 5 lives
        meter: 0,
        isGameOver: false,
        isGameStarted: false, // false = attract mode overlay is visible
        isRestarting: false,
        isStingerPlaying: false,
        isRestartStingerPlaying: false,
        isVictoryPlaying: false,
        isLeaderboardPlaying: false,
        isEnteringInitials: false,
        isTallying: false,
        isReadyToTally: false,
        currentInitials: 'AAA',
        editingInitialIndex: 0
    });

    const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);

    useEffect(() => {
        loadLeaderboard().then(setLeaderboard);
    }, []);
    const gameStateRef = useRef<GameState>(gameState);
    useEffect(() => {
        gameStateRef.current = gameState;
    }, [gameState]);

    // Mirror leaderboard in a ref so the game-loop event handlers (mounted once with [] deps)
    // always see the current value instead of the stale initial empty array.
    const leaderboardRef = useRef<LeaderboardEntry[]>([]);
    useEffect(() => {
        leaderboardRef.current = leaderboard;
    }, [leaderboard]);

    const [displayScore, setDisplayScore] = useState(0);
    const bubbleParticlesRef = useRef<Particle[]>([]);


    // Game Loop Refs
    const playerRef = useRef<Entity>({
        x: CANVAS_WIDTH / 2 - 100,
        y: CANVAS_HEIGHT - 175, // Shifted to sit slightly higher on the floor
        width: 200,
        height: 200,
        color: '#00cc00',
        vx: 0,
        vy: 0
    });

    const projectilesRef = useRef<Entity[]>([]);
    const lastShotTimeRef = useRef<number>(0);

    const enemiesRef = useRef<Entity[]>([]);
    const explosionsRef = useRef<Explosion[]>([]);
    const keysRef = useRef<{ [key: string]: boolean }>({});
    const animationFrameRef = useRef<number>(0);
    const lastTimeRef = useRef<number>(0);
    const enemySpawnTimerRef = useRef<number>(0);
    const killCountRef = useRef<number>(0);
    const powerLevelRef = useRef<number>(0); // 0=default, 1=fan, 2=fan+fast
    const damageFlashOpacityRef = useRef<number>(0);
    const lastPowerupLevelRef = useRef<number>(0);
    const lastWharfRatLevelRef = useRef<number>(0);
    const lastSpeedFlagLevelRef = useRef<number>(0);
    const isSpeedBuffedRef = useRef<boolean>(false);

    // Idle Attract Timer Ref
    const idleTimeoutRef = useRef<number | null>(null);

    // Dynamic Scale for Window bounds to prevent bottom clipping
    const [windowScale, setWindowScale] = useState(1);
    useEffect(() => {
        const handleResize = () => {
            const scaleX = window.innerWidth / CANVAS_WIDTH;
            const scaleY = window.innerHeight / CANVAS_HEIGHT;
            setWindowScale(Math.min(scaleX, scaleY));
        };
        handleResize();
        window.addEventListener('resize', handleResize);
        return () => window.removeEventListener('resize', handleResize);
    }, []);

    // Assets
    const spoolImageRef = useRef<HTMLImageElement | null>(null);
    const enemyOldBayImageRef = useRef<HTMLImageElement | null>(null);
    const enemyMalletImageRef = useRef<HTMLImageElement | null>(null);
    const enemyCornImageRef = useRef<HTMLImageElement | null>(null);
    const enemyNattyBohImageRef = useRef<HTMLImageElement | null>(null);
    const enemyPowerUpImageRef = useRef<HTMLImageElement | null>(null);
    const enemyWharfRatImageRef = useRef<HTMLImageElement | null>(null);
    const enemySpeedFlagImageRef = useRef<HTMLImageElement | null>(null);
    const bgImageRef = useRef<HTMLImageElement | null>(null);
    const laserImageRef = useRef<HTMLImageElement | null>(null);

    // Audio Refs
    const musicRef = useRef<HTMLAudioElement | null>(null);
    const shootSoundRef = useRef<HTMLAudioElement | null>(null);
    const deathSoundRef = useRef<HTMLAudioElement | null>(null);
    const gameOverSoundRef = useRef<HTMLAudioElement | null>(null);
    const levelUpSoundRef = useRef<HTMLAudioElement | null>(null);
    const startGameSoundRef = useRef<HTMLAudioElement | null>(null);
    const hunSoundRef = useRef<HTMLAudioElement | null>(null);
    const hurtSoundRef = useRef<HTMLAudioElement | null>(null);
    const tryAgainSoundRef = useRef<HTMLAudioElement | null>(null);
    const tryAgainSoundRef2 = useRef<HTMLAudioElement | null>(null);
    const revivedSoundRef = useRef<HTMLAudioElement | null>(null);
    const oneUpSoundRef = useRef<HTMLAudioElement | null>(null);
    const malletSoundRef = useRef<HTMLAudioElement | null>(null);
    const powerUpSoundRef = useRef<HTMLAudioElement | null>(null);
    const tripleShotSoundRef = useRef<HTMLAudioElement | null>(null);
    const scoreTalleySoundRef = useRef<HTMLAudioElement | null>(null);
    const finalTalleySoundRef = useRef<HTMLAudioElement | null>(null);
    const victoryMusicRef = useRef<HTMLAudioElement | null>(null);

    useEffect(() => {
        if (typeof window !== 'undefined') {
            const oldbay = new Image();
            oldbay.src = enemyOldBaySprite;
            enemyOldBayImageRef.current = oldbay;

            const mallet = new Image();
            mallet.src = enemyMalletSprite;
            enemyMalletImageRef.current = mallet;

            const powerup = new Image();
            powerup.src = powerUpSprite;
            enemyPowerUpImageRef.current = powerup;

            const speedflag = new Image();
            speedflag.src = speedFlagSprite;
            enemySpeedFlagImageRef.current = speedflag;

            const wharfrat = new Image();
            wharfrat.src = wharfRatSprite;
            enemyWharfRatImageRef.current = wharfrat;

            const corn = new Image();
            corn.src = enemyCornSprite;
            enemyCornImageRef.current = corn;

            const nattyboh = new Image();
            nattyboh.src = enemyNattyBohSprite;
            enemyNattyBohImageRef.current = nattyboh;

            const bg = new Image();
            bg.src = gameBg;
            bgImageRef.current = bg;

            const laser = new Image();
            laser.src = laserImg;
            laserImageRef.current = laser;

            // Initialize Audio
            musicRef.current = new Audio(gameMusic);
            musicRef.current.loop = true;
            musicRef.current.volume = 0.45; // reduced by 1-2 decibels

            shootSoundRef.current = new Audio(playerShotSound);
            shootSoundRef.current.volume = 0.3;

            deathSoundRef.current = new Audio(spriteDeathSound);
            deathSoundRef.current.volume = 0.4;

            gameOverSoundRef.current = new Audio(gameOverSound);
            gameOverSoundRef.current.volume = 0.5;

            levelUpSoundRef.current = new Audio(levelUpSound);
            levelUpSoundRef.current.volume = 0.5;

            startGameSoundRef.current = new Audio(startGameSound);
            startGameSoundRef.current.volume = 0.6;

            hunSoundRef.current = new Audio(hunSoundFile);
            hunSoundRef.current.volume = 1.0;

            hurtSoundRef.current = new Audio(hurtSound);
            hurtSoundRef.current.volume = 0.5;

            tryAgainSoundRef.current = new Audio(tryAgain1);
            tryAgainSoundRef.current.volume = 0.3;

            tryAgainSoundRef2.current = new Audio(tryAgain2);
            tryAgainSoundRef2.current.volume = 0.3;

            revivedSoundRef.current = new Audio(revivedSoundFile);
            revivedSoundRef.current.volume = 0.7;

            oneUpSoundRef.current = new Audio(oneUpSound);
            oneUpSoundRef.current.volume = 0.5;

            malletSoundRef.current = new Audio(malletSound);
            malletSoundRef.current.volume = 0.6;

            // Power up sounds
            powerUpSoundRef.current = new Audio(powerUpSoundEffect);
            powerUpSoundRef.current.volume = 0.5;

            tripleShotSoundRef.current = new Audio(tripleShotSoundEffect);
            tripleShotSoundRef.current.volume = 0.4;

            scoreTalleySoundRef.current = new Audio(scoreTalleySound);
            scoreTalleySoundRef.current.volume = 1.0; // Max out tally sounds to cut through victory music
            scoreTalleySoundRef.current.loop = true; // Loop the counting sound

            finalTalleySoundRef.current = new Audio(finalTalleySound);
            finalTalleySoundRef.current.volume = 1.0; // Max out the final 'ding'

            victoryMusicRef.current = new Audio(victoryMusicWav);
            victoryMusicRef.current.volume = 0.6;
        }

        return () => {
            // Cleanup Audio
            if (musicRef.current) {
                musicRef.current.pause();
                musicRef.current.currentTime = 0;
            }
            if (victoryMusicRef.current) {
                victoryMusicRef.current.pause();
                victoryMusicRef.current.currentTime = 0;
            }
        };
    }, []);

    useEffect(() => {
        const attemptPlay = () => {
            if (musicRef.current && !gameState.isGameOver && !gameState.isVictoryPlaying) {
                musicRef.current.play().catch(() => {
                    // Autoplay policy prevented it, will start on first interaction
                });
            }
        };
        attemptPlay();
        window.addEventListener('click', attemptPlay, { once: true });
        return () => window.removeEventListener('click', attemptPlay);
    }, [gameState.isGameOver, gameState.isVictoryPlaying]);

    // --- Idle Attract Mode Timer Logic ---
    const resetIdleTimer = () => {
        if (idleTimeoutRef.current) {
            window.clearTimeout(idleTimeoutRef.current);
        }

        // Only set the idle timer if we are strictly on the Start Screen
        if (!gameState.isGameStarted && !gameState.isLeaderboardPlaying && !gameState.isEnteringInitials && !gameState.isGameOver && !gameState.isVictoryPlaying) {
            idleTimeoutRef.current = window.setTimeout(() => {
                // Pull up the leaderboard attract screen without pausing the music
                setGameState(prev => ({
                    ...prev,
                    isLeaderboardPlaying: true
                }));
            }, 60000); // 1 minute
        }
    };

    useEffect(() => {
        // Only bind these listeners when sitting doing nothing on the start screens
        if (!gameState.isGameStarted) {
            window.addEventListener('mousemove', resetIdleTimer);
            window.addEventListener('mousedown', resetIdleTimer);
            window.addEventListener('keydown', resetIdleTimer);
            resetIdleTimer(); // start it initially

            return () => {
                window.removeEventListener('mousemove', resetIdleTimer);
                window.removeEventListener('mousedown', resetIdleTimer);
                window.removeEventListener('keydown', resetIdleTimer);
                if (idleTimeoutRef.current) window.clearTimeout(idleTimeoutRef.current);
            };
        } else {
            // Unbind and clear if we are playing
            if (idleTimeoutRef.current) window.clearTimeout(idleTimeoutRef.current);
        }
    }, [gameState.isGameStarted, gameState.isLeaderboardPlaying, gameState.isEnteringInitials, gameState.isGameOver, gameState.isVictoryPlaying]);

    // --- 15 Second Leaderboard Timeout Logic ---
    useEffect(() => {
        let leaderboardTimeout: number;
        // If we are showing the leaderboard but NO game is active (so it's the attract mode)
        if (gameState.isLeaderboardPlaying && !gameState.isGameStarted && !gameState.isGameOver && !gameState.isVictoryPlaying && !gameState.isEnteringInitials) {
            leaderboardTimeout = window.setTimeout(() => {
                setGameState(prev => ({ ...prev, isLeaderboardPlaying: false }));
            }, 15000); // 15 seconds
        }
        return () => {
            if (leaderboardTimeout) window.clearTimeout(leaderboardTimeout);
        };
    }, [gameState.isLeaderboardPlaying, gameState.isGameStarted, gameState.isGameOver, gameState.isVictoryPlaying, gameState.isEnteringInitials]);

    // Play Sound Helper (Clones for overlapping sounds)
    const playSound = (audioRef: React.MutableRefObject<HTMLAudioElement | null>) => {
        if (audioRef.current) {
            const clone = audioRef.current.cloneNode() as HTMLAudioElement;
            clone.volume = audioRef.current.volume;
            clone.play().catch(() => { }); // Ignore interaction errors
        }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
        resetIdleTimer(); // Any keypress resets the idle timer
        const gs = gameStateRef.current;

        // --- Initials Entry Logic ---
        if (gs.isEnteringInitials) {
            e.preventDefault();
            const chars = gs.currentInitials.split('');
            const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!? ";

            if (e.key === 'ArrowUp') {
                const currentIndex = alphabet.indexOf(chars[gs.editingInitialIndex]);
                const nextIndex = (currentIndex - 1 + alphabet.length) % alphabet.length;
                chars[gs.editingInitialIndex] = alphabet[nextIndex];
                setGameState(prev => ({ ...prev, currentInitials: chars.join('') }));
            } else if (e.key === 'ArrowDown') {
                const currentIndex = alphabet.indexOf(chars[gs.editingInitialIndex]);
                const nextIndex = (currentIndex + 1) % alphabet.length;
                chars[gs.editingInitialIndex] = alphabet[nextIndex];
                setGameState(prev => ({ ...prev, currentInitials: chars.join('') }));
            } else if (e.key === 'ArrowLeft') {
                setGameState(prev => ({ ...prev, editingInitialIndex: Math.max(0, prev.editingInitialIndex - 1) }));
            } else if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'Enter') {
                if (gs.editingInitialIndex < 2) {
                    setGameState(prev => ({ ...prev, editingInitialIndex: prev.editingInitialIndex + 1 }));
                } else {
                    // Submit High Score
                    const newEntry: LeaderboardEntry = {
                        initials: gs.currentInitials,
                        score: gs.score,
                        level: gs.level
                    };

                    const newBoard = [...leaderboardRef.current, newEntry]
                        .sort((a, b) => b.score - a.score)
                        .slice(0, 10);

                    setLeaderboard(newBoard);
                    saveLeaderboard(newBoard); // async — fire and forget is fine here

                    setGameState(prev => ({
                        ...prev,
                        isEnteringInitials: false,
                        isLeaderboardPlaying: true
                    }));
                }
            }
            return;
        }

        // --- Tally Screen Transition ---
        if (gs.isTallying && (e.key === ' ' || e.key === 'Enter')) {
            e.preventDefault();
            if (gs.isReadyToTally) {
                const isHighScore = gs.score > 0 &&
                    (leaderboardRef.current.length < 10 || (leaderboardRef.current.length > 0 && gs.score > leaderboardRef.current[leaderboardRef.current.length - 1].score));

                setGameState(prev => ({
                    ...prev,
                    isTallying: false,
                    isEnteringInitials: isHighScore,
                    isLeaderboardPlaying: !isHighScore,
                    isVictoryPlaying: false, // CRITICAL: Clear victory state so initials/leaderboard screens can render
                    currentInitials: 'AAA',
                    editingInitialIndex: 0
                }));
            }
            return;
        }

        // --- Victory Screen Transition ---
        if (gs.isVictoryPlaying && !gs.isTallying && (e.key === ' ' || e.key === 'Enter')) {
            e.preventDefault();
            handleShowVictoryTally();
            return;
        }

        // If we are in the Idle Leaderboard screen, any key dismisses it back to the Start Menu
        if (!gs.isGameStarted && gs.isLeaderboardPlaying && !gs.isEnteringInitials && !gs.isGameOver && !gs.isVictoryPlaying) {
            setGameState(prev => ({ ...prev, isLeaderboardPlaying: false }));
            return;
        }

        // --- Standard Gameplay Inputs ---
        if (e.key === 'ArrowLeft' || e.key === 'a') keysRef.current.left = true;
        if (e.key === 'ArrowRight' || e.key === 'd') keysRef.current.right = true;

        // Use either Space or Enter for actions
        if (e.key === ' ' || e.key === 'Enter') {
            keysRef.current.space = true;

            if (!e.repeat) {
                // Arcade bindings: Spacebar to Start or Restart
                if (!gs.isGameStarted && !gs.isStingerPlaying && !gs.isGameOver && !gs.isVictoryPlaying && !gs.isLeaderboardPlaying) {
                    handleStartGame();
                } else if (gs.isVictoryPlaying && !gs.isTallying) {
                    handleShowVictoryTally();
                } else if ((gs.isGameOver || gs.isLeaderboardPlaying) && !gs.isRestarting && !gs.isRestartStingerPlaying && !gs.isEnteringInitials) {
                    // Prevent restart directly from the idle screen!
                    if (gs.isGameStarted || gs.isGameOver) {
                        handleRestart();
                    }
                }
            }
        }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
        if (e.key === 'ArrowLeft' || e.key === 'a') keysRef.current.left = false;
        if (e.key === 'ArrowRight' || e.key === 'd') keysRef.current.right = false;
        if (e.key === ' ' || e.key === 'Enter') keysRef.current.space = false;
    };

    const fireProjectile = (time: number) => {
        const gs = gameStateRef.current;
        if (gs.isGameOver || !gs.isGameStarted) return; // Re-disabled shooting on start screen

        const cooldown = powerLevelRef.current === 2 ? SHOOT_COOLDOWN * 0.5 : SHOOT_COOLDOWN; // 50% faster

        if (time - lastShotTimeRef.current >= cooldown) {
            const p = playerRef.current;

            // Base projectile definition
            const baseProj = {
                y: p.y,
                width: 12,
                height: 36,
                color: '#ff0000',
                vy: -PROJECTILE_SPEED
            };

            if (powerLevelRef.current >= 1) {
                // 3-way fan shot
                projectilesRef.current.push(
                    { ...baseProj, x: p.x + p.width / 2 - 6, vx: 0 },
                    { ...baseProj, x: p.x + p.width / 2 - 20, vx: -2.5, vy: -PROJECTILE_SPEED * 0.95 },
                    { ...baseProj, x: p.x + p.width / 2 + 14, vx: 2.5, vy: -PROJECTILE_SPEED * 0.95 }
                );
            } else {
                // Default single shot
                projectilesRef.current.push({
                    ...baseProj,
                    x: p.x + p.width / 2 - 6,
                    vx: 0
                });
            }

            lastShotTimeRef.current = time;

            if (powerLevelRef.current >= 1) {
                playSound(tripleShotSoundRef);
            } else {
                playSound(shootSoundRef);
            }
        }
    };

    const spawnEnemy = () => {
        let type: 'oldbay' | 'corn' | 'nattyboh' | 'mallet' | 'powerup' | 'wharfrat' | 'speedflag';

        const currentLevel = gameStateRef.current.level;

        // Deterministic spawns
        const isOddLevel = currentLevel >= 3 && currentLevel % 2 !== 0;
        const isEvenLevel = currentLevel >= 2 && currentLevel % 2 === 0;

        // Rat chance scales up slightly but only rolls exactly ONCE on Even levels
        const hasSpawnedRatThisLevel = lastWharfRatLevelRef.current === currentLevel;
        const wharfRatChance = (isEvenLevel && !hasSpawnedRatThisLevel) ? Math.min(0.25, 0.08 + (currentLevel * 0.015)) : 0;

        const isSpeedFlagLevel = currentLevel >= 8 && currentLevel % 8 === 0;

        if (isSpeedFlagLevel && lastSpeedFlagLevelRef.current !== currentLevel) {
            type = 'speedflag';
            lastSpeedFlagLevelRef.current = currentLevel;
        } else if (isOddLevel && lastPowerupLevelRef.current !== currentLevel) {
            type = 'powerup';
            lastPowerupLevelRef.current = currentLevel;
        } else if (killCountRef.current > 0 && killCountRef.current % 15 === 0) {
            type = 'oldbay';
            killCountRef.current += 2; // Jump past the modulus divisor to prevent duplicate frame spawns
        } else {
            const malletSpawnRate = currentLevel >= 5 ? 5 : 10;
            if (killCountRef.current > 0 && killCountRef.current % malletSpawnRate === 0) {
                type = 'mallet';
                killCountRef.current++;
            } else {
                const rand = Math.random();
                if (rand < wharfRatChance) {
                    type = 'wharfrat';
                    lastWharfRatLevelRef.current = currentLevel; // Cap Wharf Rat at 1 per round
                } else {
                    const cornChance = Math.min(0.85, 0.60 + (currentLevel * 0.05));
                    if (rand > cornChance) {
                        type = 'nattyboh';
                    } else {
                        type = 'corn';
                    }
                }
            }
        } // The outer logic block is now properly capped here!

        // Adjusted aspect ratios so they aren't warped
        const width = type === 'nattyboh' ? 45 : type === 'mallet' ? 115 : type === 'powerup' ? 82 : type === 'speedflag' ? 80 : type === 'wharfrat' ? 150 : type === 'oldbay' ? 55 : 50;
        const height = type === 'nattyboh' ? 85 : type === 'mallet' ? 115 : type === 'powerup' ? 82 : type === 'speedflag' ? 80 : type === 'wharfrat' ? 95 : type === 'oldbay' ? 58 : type === 'corn' ? 50 : 60;

        const padding = 120; // Increased padding to prevent edge spawns
        const x = Math.random() * (CANVAS_WIDTH - width - padding * 2) + padding;

        const drift = (Math.random() - 0.5) * 0.5;
        // Basic enemies increase speed steeper (-0.4 per level)
        const speedLevelMultiplier = (type === 'nattyboh' || type === 'corn' || type === 'wharfrat') ? currentLevel : 1;
        let baseSpeed = ENEMY_BASE_SPEED + (speedLevelMultiplier * 0.4);

        if (type === 'nattyboh') baseSpeed *= 0.6; // slow
        if (type === 'oldbay') baseSpeed *= 1.4; // fast
        if (type === 'corn') baseSpeed *= 1.15;
        if (type === 'mallet') baseSpeed *= 0.9; // medium
        if (type === 'powerup') baseSpeed *= 1.3; // fast
        if (type === 'speedflag') baseSpeed *= 1.2; // fast
        if (type === 'wharfrat') baseSpeed *= 1.15; // Slow down the rat fall speed significantly from 1.5

        const health = type === 'nattyboh' ? 2 : 1;

        enemiesRef.current.push({
            x,
            y: -height,
            width,
            height,
            color: '#ffffff',
            vx: drift,
            vy: baseSpeed,
            health,
            type
        });
    };

    const update = (time: number, deltaTime: number) => {
        // Damage Flash Fade (runs regardless of pause state)
        if (damageFlashOpacityRef.current > 0) {
            damageFlashOpacityRef.current = Math.max(0, damageFlashOpacityRef.current - deltaTime * 0.003);
        }

        const gs = gameStateRef.current;
        if (gs.isGameOver || !gs.isGameStarted || gs.isVictoryPlaying || gs.isEnteringInitials || gs.isLeaderboardPlaying || gs.isTallying) return; // Freeze engine on post-game/menus

        const player = playerRef.current;

        // Player Movement
        const currentSpeed = isSpeedBuffedRef.current ? PLAYER_SPEED * 2 : PLAYER_SPEED;
        if (keysRef.current.left) {
            player.x = Math.max(0, player.x - currentSpeed);
        }
        if (keysRef.current.right) {
            player.x = Math.min(CANVAS_WIDTH - player.width, player.x + currentSpeed);
        }

        // Direct DOM Update
        if (playerDomRef.current) {
            playerDomRef.current.style.left = `${player.x}px`;
            playerDomRef.current.style.top = `${player.y}px`;
        }

        // Shooting
        if (keysRef.current.space) {
            fireProjectile(time);
        }

        // Projectiles
        for (let i = projectilesRef.current.length - 1; i >= 0; i--) {
            const p = projectilesRef.current[i];
            p.x += p.vx; // Apply horizontal velocity for fan shot
            p.y += p.vy;
            if (p.y < -20 || p.x < -20 || p.x > CANVAS_WIDTH + 20) {
                projectilesRef.current.splice(i, 1);
            }
        }

        // Bubble Particles Update
        for (let i = bubbleParticlesRef.current.length - 1; i >= 0; i--) {
            const p = bubbleParticlesRef.current[i];
            p.y += p.vy;
            p.x += Math.sin(time * 0.005 + p.y * 0.05) * p.vx; // Wobbly
            p.life -= 1;

            if (p.life <= 0 || p.y < -50) {
                bubbleParticlesRef.current.splice(i, 1);
            }
        }

        // Explosions update
        for (let i = explosionsRef.current.length - 1; i >= 0; i--) {
            const exp = explosionsRef.current[i];
            for (let j = exp.particles.length - 1; j >= 0; j--) {
                const p = exp.particles[j];
                p.x += p.vx;
                p.y += p.vy;
                p.life -= 1;
                if (p.life <= 0) {
                    exp.particles.splice(j, 1);
                }
            }
            if (exp.particles.length === 0) {
                explosionsRef.current.splice(i, 1);
            }
        }

        // Increase enemy spawn rate with level
        enemySpawnTimerRef.current += deltaTime;
        // Cap spawn at 400ms instead of 150ms, scale less aggressively
        const spawnInterval = Math.max(400, 2000 - (gs.level * 150));

        if (enemySpawnTimerRef.current > spawnInterval) {
            spawnEnemy();
            enemySpawnTimerRef.current = 0;
        }

        // Enemies
        for (let i = enemiesRef.current.length - 1; i >= 0; i--) {
            const enemy = enemiesRef.current[i];
            enemy.y += enemy.vy;
            enemy.x += enemy.vx;

            if (enemy.x <= 0 || enemy.x + enemy.width >= CANVAS_WIDTH) {
                enemy.vx *= -1;
            }

            if (enemy.y > CANVAS_HEIGHT) {
                enemiesRef.current.splice(i, 1);

                // Only take a life for enemy ships passing, not powerups/bonuses and not for ignoring the Wharf Rat!
                if (enemy.type !== 'oldbay' && enemy.type !== 'powerup' && enemy.type !== 'mallet' && enemy.type !== 'speedflag' && enemy.type !== 'wharfrat') {
                    playSound(hurtSoundRef); // <--- New Hurt Sound
                    // Decrease power level by 1 instead of complete reset, keeping them in the game longer
                    powerLevelRef.current = Math.max(0, powerLevelRef.current - 1);
                    isSpeedBuffedRef.current = false; // Strip speed buff on hit
                    damageFlashOpacityRef.current = 0.5; // Flash screen red (slightly transparent to not be too blinding)

                    setGameState(prev => {
                        const newLives = prev.lives - 1;
                        if (newLives <= 0) {
                            setTimeout(() => handleGameOver(), 0);
                            return {
                                ...prev, lives: newLives,
                                isEnteringInitials: false,
                                currentInitials: ''
                            };
                        }
                        return { ...prev, lives: newLives };
                    });
                }
                continue;
            }

            // Don't process collisions for enemies that haven't fully entered the screen yet
            if (enemy.y < 0) continue;

            // Collision
            let hit = false;
            for (let j = projectilesRef.current.length - 1; j >= 0; j--) {
                const proj = projectilesRef.current[j];
                if (checkCollision(proj, enemy)) {
                    projectilesRef.current.splice(j, 1);

                    if (enemy.health) enemy.health--;

                    if (!enemy.health || enemy.health <= 0) {
                        enemiesRef.current.splice(i, 1);
                        hit = true;

                        if (enemy.type === 'wharfrat') {
                            // Shooting the Wharf Rat is a PENALTY!
                            playSound(hurtSoundRef);
                            damageFlashOpacityRef.current = 0.5;

                            // Create an angry red explosion
                            explosionsRef.current.push({
                                particles: Array.from({ length: 20 }).map(() => ({
                                    x: enemy.x + enemy.width / 2,
                                    y: enemy.y + enemy.height / 2,
                                    vx: (Math.random() - 0.5) * 10,
                                    vy: (Math.random() - 0.5) * 10,
                                    life: 20,
                                    maxLife: 20,
                                    color: '#ff0000',
                                    size: Math.random() * 6 + 2
                                }))
                            });

                            setGameState(prev => {
                                const newLives = prev.lives - 1;
                                if (newLives <= 0) {
                                    setTimeout(() => handleGameOver(), 0);
                                    return {
                                        ...prev, lives: newLives,
                                        isEnteringInitials: false,
                                        currentInitials: ''
                                    };
                                }
                                return { ...prev, lives: newLives };
                            });

                            // Exit the projectile loop since the rat is dead and handled fully
                            break;
                        }

                        playSound(deathSoundRef);

                        setGameState(prev => {
                            let points = enemy.type === 'nattyboh' ? 50 : (enemy.type === 'oldbay' ? 10 : 20);
                            let meterGain = enemy.type === 'nattyboh' ? 15 : 5;

                            // 16-bit Particle Explosion Helper
                            const createExplosion = (target: Entity, isNuke: boolean = false) => {
                                const particleCount = isNuke ? 30 : 15;

                                // Old Bay Orange palette
                                const colors = ['#ff5500', '#ff3300', '#cc3300', '#ff7700'];
                                if (target.type === 'mallet') {
                                    colors.push('#aa5555', '#993333'); // Mallet wood colors
                                }
                                if (target.type === 'powerup') {
                                    colors.push('#00ffff', '#0099ff', '#ffffff'); // Blue/cyan powerup hit
                                }

                                const particles: Particle[] = [];

                                for (let p = 0; p < particleCount; p++) {
                                    const angle = Math.random() * Math.PI * 2;
                                    const speed = Math.random() * (isNuke ? 8 : 5) + 2;
                                    particles.push({
                                        x: target.x + target.width / 2,
                                        y: target.y + target.height / 2,
                                        vx: Math.cos(angle) * speed,
                                        vy: Math.sin(angle) * speed,
                                        life: isNuke ? 30 : 20,
                                        maxLife: isNuke ? 30 : 20,
                                        color: colors[Math.floor(Math.random() * colors.length)],
                                        size: Math.random() * 3 + 2 // 2 to 5 px squares (smaller)
                                    });
                                }
                                return { particles };
                            };

                            // Primary target explosion
                            explosionsRef.current.push(createExplosion(enemy, enemy.type === 'mallet'));

                            // Increment kill counter for deterministic spawning
                            if (enemy.type !== 'oldbay' && enemy.type !== 'mallet' && enemy.type !== 'powerup' && enemy.type !== 'speedflag') {
                                killCountRef.current++;
                            }

                            let livesGain = 0;

                            // Power Up Feature!
                            if (enemy.type === 'powerup') {
                                powerLevelRef.current = Math.min(powerLevelRef.current + 1, 2);
                                points += 25;
                                playSound(powerUpSoundRef);
                            }

                            // Speed Flag Feature!
                            if (enemy.type === 'speedflag') {
                                isSpeedBuffedRef.current = true;
                                points += 25;
                                playSound(powerUpSoundRef); // Same pickup sound
                            }

                            // Old Bay 1-Up Feature!
                            if (enemy.type === 'oldbay') {
                                livesGain = 1;
                                points += 50;
                                playSound(oneUpSoundRef); // Special sound for 1-Up
                            }

                            // Mallet Nuke Feature!
                            if (enemy.type === 'mallet') {
                                // Filter out powerups so they survive the blast
                                const targetsToDestroy = enemiesRef.current.filter(e => e.type !== 'powerup');
                                const survivingEntities = enemiesRef.current.filter(e => e.type === 'powerup');

                                const destroyedCount = targetsToDestroy.length;
                                points += destroyedCount * 15; // Bonus points for all enemies nuked
                                meterGain += destroyedCount * 2;

                                // Spawn explosions for all nuked enemies
                                targetsToDestroy.forEach(e => {
                                    explosionsRef.current.push(createExplosion(e, true));
                                });

                                // Keep only the survivors (powerups)
                                enemiesRef.current = survivingEntities;
                                playSound(malletSoundRef); // Special sound for the Mallet Nuke
                            }

                            const newMeter = prev.meter + meterGain;
                            const nextLives = Math.min(prev.lives + livesGain, 5); // Clamp max lives to 5

                            if (newMeter >= 100) {
                                if (prev.level >= 15) {
                                    // Victory Condition Reached!
                                    setTimeout(() => handleVictory(), 0);

                                    return {
                                        ...prev,
                                        score: prev.score + points + 5000, // Massive finish bonus!
                                        meter: 100,
                                        lives: nextLives,
                                    };
                                }

                                playSound(levelUpSoundRef);
                                const nextLevel = Math.min(prev.level + 1, 15); // Hard cap at 15

                                // Instantly trigger the power up spawn if starting an odd level >= 3
                                if (nextLevel >= 3 && nextLevel % 2 !== 0) {
                                    enemySpawnTimerRef.current = 9999;
                                }

                                // Spawn Canvas Bubbles replacing laggy video
                                for (let b = 0; b < 100; b++) {
                                    bubbleParticlesRef.current.push({
                                        x: (Math.random() < 0.5 ? Math.random() * 250 : CANVAS_WIDTH - 250 + Math.random() * 250), // Spawn primarily on edges
                                        y: CANVAS_HEIGHT + Math.random() * 300,
                                        vx: (Math.random() * 2 + 1), // Wobble amplitude
                                        vy: -(Math.random() * 4 + 4), // Move UP
                                        life: 300,
                                        maxLife: 300,
                                        color: `rgba(0, 255, 255, ${Math.random() * 0.3 + 0.15})`, // Cyan
                                        size: Math.random() * 40 + 5
                                    });
                                }

                                return {
                                    ...prev,
                                    score: prev.score + points + 100, // Bonus for level clear
                                    level: nextLevel,
                                    lives: nextLives,
                                    meter: 0
                                };
                            }
                            return {
                                ...prev,
                                score: prev.score + points,
                                lives: nextLives,
                                meter: newMeter
                            };
                        });
                    } else {
                        // Optional: play a minor hit sound or visual effect here
                        // For now, just continue
                    }

                    break;
                }
            }
            if (hit) continue;
        }
    };

    const handleGameOver = () => {
        setGameState(prev => ({
            ...prev,
            isGameOver: true,
            isTallying: true,
            isReadyToTally: false,
            isEnteringInitials: false,
            isLeaderboardPlaying: false
        }));

        if (musicRef.current) {
            musicRef.current.pause();
            musicRef.current.currentTime = 0;
        }
        playSound(gameOverSoundRef);
    };

    const handleVictory = () => {
        setGameState(prev => ({
            ...prev,
            isVictoryPlaying: true,
            isGameOver: false,
            isTallying: false,
            isReadyToTally: false
        }));

        if (musicRef.current) {
            musicRef.current.pause();
            musicRef.current.currentTime = 0;
        }

        if (victoryMusicRef.current) {
            victoryMusicRef.current.currentTime = 0;
            victoryMusicRef.current.play().catch(() => { });
        }
    };

    const handleShowVictoryTally = () => {
        if (victoryMusicRef.current) {
            victoryMusicRef.current.pause();
            victoryMusicRef.current.currentTime = 0;
        }

        setGameState(prev => ({
            ...prev,
            isTallying: true,
            isReadyToTally: false
        }));
    };

    const handleShowLeaderboard = () => {
        const gs = gameStateRef.current;
        const isHighScore = gs.score > 0 &&
            (leaderboard.length < 10 || (leaderboard.length > 0 && gs.score > leaderboard[leaderboard.length - 1].score));

        setGameState(prev => ({
            ...prev,
            isVictoryPlaying: false,
            isEnteringInitials: isHighScore,
            isLeaderboardPlaying: !isHighScore,
            isReadyToTally: false,
            currentInitials: 'AAA',
            editingInitialIndex: 0
        }));
        setDisplayScore(0);
    };

    const checkCollision = (a: Entity, b: Entity) => {
        return (
            a.x < b.x + b.width &&
            a.x + a.width > b.x &&
            a.y < b.y + b.height &&
            a.y + a.height > b.y
        );
    };

    const drawGrid = (ctx: CanvasRenderingContext2D) => {
        ctx.save();
        ctx.strokeStyle = '#22c55e'; // Our Green
        ctx.globalAlpha = 0.05; // Even fainter
        ctx.lineWidth = 1;

        const cellSize = 50;

        // Vertical lines
        for (let x = 0; x <= CANVAS_WIDTH; x += cellSize) {
            ctx.beginPath();
            ctx.moveTo(x, 0);
            ctx.lineTo(x, CANVAS_HEIGHT);
            ctx.stroke();
        }

        // Horizontal lines
        for (let y = 0; y <= CANVAS_HEIGHT; y += cellSize) {
            ctx.beginPath();
            ctx.moveTo(0, y);
            ctx.lineTo(CANVAS_WIDTH, y);
            ctx.stroke();
        }

        // Diagonal lines for "3D" slicer feel
        ctx.globalAlpha = 0.02;
        for (let i = -CANVAS_HEIGHT; i <= CANVAS_WIDTH; i += cellSize * 1.5) {
            ctx.beginPath();
            ctx.moveTo(i, 0);
            ctx.lineTo(i + CANVAS_HEIGHT, CANVAS_HEIGHT);
            ctx.stroke();
        }

        ctx.restore();
    };

    const draw = (ctx: CanvasRenderingContext2D, time: number) => {
        // Clear (Transparent)
        ctx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

        if (!gameStateRef.current.isGameStarted) return; // Stop drawing entities if not started

        // Draw Bubbles
        bubbleParticlesRef.current.forEach(p => {
            ctx.save();
            ctx.globalCompositeOperation = 'lighter'; // Linear Dodge blend mode
            ctx.fillStyle = p.color;
            // High-performance smooth native bubbles
            const r = p.size / 2;
            ctx.beginPath();
            ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
            ctx.fill();

            // Smooth Highlight
            ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
            ctx.beginPath();

            // Offset the reflection to the top-left
            const hx = p.x - r * 0.35;
            const hy = p.y - r * 0.35;
            const hr = r * 0.25; // Highlight radius

            ctx.arc(hx, hy, hr, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
        });

        // Projectiles
        projectilesRef.current.forEach(p => {
            const img = laserImageRef.current;
            if (img && img.complete && img.naturalWidth > 0) {
                // Determine orientation based on velocity if fan-shot
                ctx.save();
                const cx = p.x + p.width / 2;
                const cy = p.y + p.height / 2;

                ctx.translate(cx, cy);

                // Calculate angle. Up is basically (vx: 0, vy: -PROJECTILE_SPEED)
                // Math.atan2 takes (y, x). atan2(-10, 0) -> -Math.PI/2 (-90 deg)
                // We add PI/2 (90 deg) because the sprite is drawn pointing straight UP.
                const angle = Math.atan2(p.vy, p.vx) + Math.PI / 2;

                ctx.rotate(angle);
                ctx.drawImage(img, -p.width / 2, -p.height / 2, p.width, p.height);
                ctx.restore();
            } else {
                ctx.fillStyle = '#ff0000';
                ctx.fillRect(p.x, p.y, p.width, p.height);
            }
        });

        // Enemies
        enemiesRef.current.forEach(e => {
            let img = enemyOldBayImageRef.current;
            if (e.type === 'corn' && enemyCornImageRef.current) {
                img = enemyCornImageRef.current;
            } else if (e.type === 'nattyboh' && enemyNattyBohImageRef.current) {
                img = enemyNattyBohImageRef.current;
            } else if (e.type === 'mallet' && enemyMalletImageRef.current) {
                img = enemyMalletImageRef.current;
            } else if (e.type === 'powerup' && enemyPowerUpImageRef.current) {
                img = enemyPowerUpImageRef.current;
            } else if (e.type === 'wharfrat' && enemyWharfRatImageRef.current) {
                img = enemyWharfRatImageRef.current;
            } else if (e.type === 'speedflag' && enemySpeedFlagImageRef.current) {
                img = enemySpeedFlagImageRef.current;
            }

            if (img && img.complete && img.naturalWidth > 0) {
                ctx.save();
                const cx = e.x + e.width / 2;
                const cy = e.y + e.height / 2;

                ctx.translate(cx, cy);

                if (e.type === 'speedflag') {
                    // Apply subtle wavy animation effect using sine for the flag
                    const waveScaleX = 1 + Math.sin(time * 0.004 + e.y * 0.05) * 0.05;
                    const waveScaleY = 1 + Math.cos(time * 0.004 + e.x * 0.05) * 0.05;
                    ctx.scale(waveScaleX, waveScaleY);
                } else {
                    // Slow rotation, slightly out of phase based on x coordinate
                    const rotation = Math.sin((time + e.x * 10) * 0.002) * 0.25;
                    ctx.rotate(rotation);
                }

                ctx.drawImage(img, -e.width / 2, -e.height / 2, e.width, e.height);
                ctx.restore();
            } else {
                ctx.fillStyle = e.color;
                ctx.fillRect(e.x, e.y, e.width, e.height);
            }
        });

        // Explosions
        explosionsRef.current.forEach(exp => {
            exp.particles.forEach(p => {
                ctx.save();
                ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
                ctx.fillStyle = p.color;
                ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
                ctx.restore();
            });
        });

        // Damage Flash Post-Processing
        if (damageFlashOpacityRef.current > 0) {
            ctx.save();
            ctx.fillStyle = `rgba(255, 0, 0, ${Math.min(damageFlashOpacityRef.current, 0.5)})`;
            ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
            ctx.restore();
        }
    };

    const loop = (time: number) => {
        if (!lastTimeRef.current) lastTimeRef.current = time;
        const deltaTime = time - lastTimeRef.current;
        lastTimeRef.current = time;

        update(time, deltaTime);

        const canvas = canvasRef.current;
        if (canvas) {
            const ctx = canvas.getContext('2d');
            if (ctx) draw(ctx, time);
        }

        animationFrameRef.current = requestAnimationFrame(loop);
    };

    useEffect(() => {
        window.addEventListener('keydown', handleKeyDown);
        window.addEventListener('keyup', handleKeyUp);
        animationFrameRef.current = requestAnimationFrame(loop);
        return () => {
            window.removeEventListener('keydown', handleKeyDown);
            window.removeEventListener('keyup', handleKeyUp);
            if (animationFrameRef.current) cancelAnimationFrame(animationFrameRef.current);
        };
    }, []); // Game loop explicitly decoupled from ALL React dependencies!



    const handleStartGame = () => {
        setGameState(prev => ({ ...prev, isStingerPlaying: true }));
        playSound(startGameSoundRef); // <--- New Start Sound
        playSound(hunSoundRef); // <--- New 'Hun' Voice Line

        if (revivedSoundRef.current) {
            revivedSoundRef.current.pause();
            revivedSoundRef.current.currentTime = 0;
        }

        if (musicRef.current) {
            if (musicRef.current.paused) {
                musicRef.current.play().catch(() => { });
            }
        }
    };

    const handleStingerEnded = () => {
        setGameState(prev => ({
            ...prev,
            isStingerPlaying: false,
            isGameStarted: true,
            score: 0,
            level: 1,
            lives: 5,
            meter: 0,
            isVictoryPlaying: false,
            isEnteringInitials: false,
            currentInitials: ''
        }));
        setDisplayScore(0);

        // Force stop lingering revival audio
        if (revivedSoundRef.current) {
            revivedSoundRef.current.pause();
            revivedSoundRef.current.currentTime = 0;
        }

        // Reset enemies and projectiles on real start
        enemiesRef.current = [];
        projectilesRef.current = [];
        explosionsRef.current = [];
        killCountRef.current = 0;
        powerLevelRef.current = 0; // Reset power on total fail/start
        lastPowerupLevelRef.current = 0;
        lastSpeedFlagLevelRef.current = 0;
        isSpeedBuffedRef.current = false;
        lastSpeedFlagLevelRef.current = 0;
        isSpeedBuffedRef.current = false;
        playerRef.current.x = CANVAS_WIDTH / 2 - 100;
        playerRef.current.y = CANVAS_HEIGHT - 175; // Ensure reset aligns with new height
    };

    const handleRestart = () => {
        const gs = gameStateRef.current;

        // If restarting from the victory leaderboard, go straight back to the attract screen
        if (gs.isLeaderboardPlaying) {
            enemiesRef.current = [];
            projectilesRef.current = [];
            explosionsRef.current = [];
            killCountRef.current = 0;
            powerLevelRef.current = 0;
            lastPowerupLevelRef.current = 0;
            lastSpeedFlagLevelRef.current = 0;
            isSpeedBuffedRef.current = false;
            playerRef.current.x = CANVAS_WIDTH / 2 - 100;
            playerRef.current.y = CANVAS_HEIGHT - 175;

            setGameState({
                score: 0,
                level: 1,
                lives: 5,
                meter: 0,
                isGameOver: false,
                isGameStarted: false, // Go to Start Screen
                isRestarting: false,
                isStingerPlaying: false,
                isRestartStingerPlaying: false,
                isVictoryPlaying: false,
                isLeaderboardPlaying: false,
                isEnteringInitials: false,
                isTallying: false,
                isReadyToTally: false,
                currentInitials: 'AAA',
                editingInitialIndex: 0
            });
            setDisplayScore(0);

            // Re-ignite attract mode music and kill victory music
            if (victoryMusicRef.current) {
                victoryMusicRef.current.pause();
                victoryMusicRef.current.currentTime = 0;
            }
            if (musicRef.current) {
                if (musicRef.current.paused) {
                    musicRef.current.play().catch(() => { });
                }
            }

            lastTimeRef.current = performance.now();
            return;
        }

        // Standard death restart uses the try-again stinger
        setGameState(prev => ({ ...prev, isRestartStingerPlaying: true }));

        playSound(revivedSoundRef);

        // Randomly pick one of the two Try Again sounds
        if (Math.random() > 0.5) {
            playSound(tryAgainSoundRef);
        } else {
            playSound(tryAgainSoundRef2);
        }
    };

    const handleRestartStingerEnded = () => {
        enemiesRef.current = [];
        projectilesRef.current = [];
        explosionsRef.current = [];
        killCountRef.current = 0;
        powerLevelRef.current = 0;
        lastPowerupLevelRef.current = 0;
        lastSpeedFlagLevelRef.current = 0;
        isSpeedBuffedRef.current = false;
        playerRef.current.x = CANVAS_WIDTH / 2 - 100;
        playerRef.current.y = CANVAS_HEIGHT - 175; // Ensure reset aligns with new height

        setGameState({
            score: 0,
            level: 1,
            lives: 5,
            meter: 0,
            isGameOver: false,
            isGameStarted: true,
            isRestarting: false,
            isStingerPlaying: false,
            isRestartStingerPlaying: false,
            isVictoryPlaying: false,
            isLeaderboardPlaying: false,
            isEnteringInitials: false,
            isTallying: false,
            isReadyToTally: false,
            currentInitials: 'AAA',
            editingInitialIndex: 0
        });
        setDisplayScore(0);

        // Cut off the "revived" audio overlay
        if (revivedSoundRef.current) {
            revivedSoundRef.current.pause();
            revivedSoundRef.current.currentTime = 0;
        }

        if (musicRef.current) {
            if (musicRef.current.paused) {
                musicRef.current.play().catch(() => { });
            }
        }

        lastTimeRef.current = performance.now();
    };

    // Stop music when closing modal
    const handleClose = () => {
        if (musicRef.current) {
            musicRef.current.pause();
        }
        onClose();
    };

    // Score Tally Animation on Game Over or Leaderboard/Victory
    useEffect(() => {
        if ((gameState.isGameOver || (gameState.isVictoryPlaying && gameState.isTallying) || gameState.isLeaderboardPlaying) && !gameState.isRestartStingerPlaying) {
            if (!gameState.isReadyToTally) {
                const delay = gameState.isVictoryPlaying ? 800 : 1500; // Snappier for victory
                const startupTimer = setTimeout(() => {
                    setGameState(prev => ({ ...prev, isReadyToTally: true }));
                }, delay);
                return () => clearTimeout(startupTimer);
            }

            if (displayScore < gameState.score) {
                if (scoreTalleySoundRef.current && scoreTalleySoundRef.current.paused) {
                    scoreTalleySoundRef.current.play().catch(() => { });
                }

                const timer = setTimeout(() => {
                    const increment = Math.max(1, Math.floor(gameState.score / 150));
                    setDisplayScore(prev => Math.min(prev + increment, gameState.score));
                }, 16);

                return () => clearTimeout(timer);
            } else if (displayScore === gameState.score && gameState.score > 0) {
                if (scoreTalleySoundRef.current) {
                    scoreTalleySoundRef.current.pause();
                    scoreTalleySoundRef.current.currentTime = 0;
                }

                if (finalTalleySoundRef.current && finalTalleySoundRef.current.currentTime === 0) {
                    finalTalleySoundRef.current.play().catch(() => { });
                }
            }
        } else {
            // Reset state block
            if (scoreTalleySoundRef.current) {
                scoreTalleySoundRef.current.pause();
                scoreTalleySoundRef.current.currentTime = 0;
            }
            if (finalTalleySoundRef.current) {
                finalTalleySoundRef.current.pause();
                finalTalleySoundRef.current.currentTime = 0;
            }
        }
    }, [gameState.isGameOver, gameState.isRestartStingerPlaying, displayScore, gameState.score, gameState.isReadyToTally, gameState.isVictoryPlaying, gameState.isLeaderboardPlaying, gameState.isTallying]);

    // Separate STABLE Effect for the 30-Second Fallback Timeout
    useEffect(() => {
        let timeout: NodeJS.Timeout;
        const gs = gameState;

        if (gs.isTallying && gs.isReadyToTally && !gs.isRestartStingerPlaying) {
            timeout = setTimeout(() => {
                const currentGs = gameStateRef.current;
                // Only trigger if we are STILL tallying!
                if (currentGs.isTallying && currentGs.isReadyToTally) {
                    const isHighScore = currentGs.score > 0 &&
                        (leaderboardRef.current.length < 10 || (leaderboardRef.current.length > 0 && currentGs.score > leaderboardRef.current[leaderboardRef.current.length - 1].score));

                    setGameState(prev => ({
                        ...prev,
                        isTallying: false,
                        isEnteringInitials: isHighScore,
                        isLeaderboardPlaying: !isHighScore,
                        isVictoryPlaying: false, // CRITICAL: Clear victory state so initials/leaderboard screens can render
                        currentInitials: 'AAA',
                        editingInitialIndex: 0
                    }));
                }
            }, 30000); // 30 seconds
        }

        return () => {
            if (timeout) clearTimeout(timeout);
        };
    }, [gameState.isTallying, gameState.isReadyToTally, gameState.isRestartStingerPlaying]);

    useEffect(() => {
        const audio = victoryMusicRef.current;
        const onEnded = () => {
            // Defensive check: only proceed if the victory screen is still actually showing and not already tallying
            if (gameStateRef.current.isVictoryPlaying && !gameStateRef.current.isTallying) {
                handleShowVictoryTally();
            }
        };

        if (audio) {
            audio.addEventListener('ended', onEnded);
            return () => audio.removeEventListener('ended', onEnded);
        }
    }, []);

    return (
        <div className="arcade-overlay" style={{ overflow: 'hidden' }}>
            <div
                className="arcade-container"
                style={{ transform: `scale(${windowScale})`, transformOrigin: 'center center' }}
            >
                {gameState.isGameStarted && !gameState.isGameOver && (
                    <div className="arcade-header">
                        <div className="score-group">
                            <div className="score">SCORE: {gameState.score.toString().padStart(6, '0')}</div>
                            <div className="level">LVL {gameState.level}</div>
                        </div>
                        <div className="meter-group">
                            <div className="meter-container">
                                <div className="meter-bar" style={{ width: `${gameState.meter}%` }} />
                            </div>
                            <div className="lives">LIVES: {'🦀'.repeat(Math.max(0, gameState.lives))}</div>
                        </div>
                    </div>
                )}

                <canvas
                    ref={canvasRef}
                    width={CANVAS_WIDTH}
                    height={CANVAS_HEIGHT}
                    className="game-canvas"
                    style={{ position: 'absolute', top: 0, left: 0, zIndex: 10 }} // Absolute so it pins to the container
                />

                {/* Original Background Layer */}
                <img
                    src={gameBg}
                    alt="Background"
                    style={{
                        position: 'absolute',
                        left: 0,
                        top: 0,
                        width: '100%',
                        height: '100%',
                        pointerEvents: 'none',
                        zIndex: -1,
                        opacity: 0.6 // Match previous draw globalAlpha
                    }}
                />

                {/* Paralax Layer (Behind Floor) */}
                {(gameState.isGameStarted || gameState.isGameOver) && (
                    <img
                        src={paralaxImg}
                        alt="Paralax"
                        style={{
                            position: 'absolute',
                            left: 0,
                            bottom: 0,
                            width: '100%',
                            height: 'auto',
                            pointerEvents: 'none',
                            zIndex: 1,
                            filter: 'brightness(0.7)' // Subduing the backdrop
                        }}
                    />
                )}

                {/* Floor Overlay (Always visible) */}
                {(gameState.isGameStarted || gameState.isGameOver) && (
                    <img
                        src={floorImg}
                        alt="Floor"
                        style={{
                            position: 'absolute',
                            left: 0,
                            bottom: 0,
                            width: '100%',
                            height: 'auto',
                            pointerEvents: 'none',
                            zIndex: 2, // Behind canvas, over paralax
                            filter: 'brightness(0.75)' // Pushing back the floor visuals slightly
                        }}
                    />
                )}

                {/* Player Overlay (Only visible when playing) */}
                {gameState.isGameStarted && (
                    <div
                        ref={playerDomRef}
                        className="player-sprite"
                        style={{
                            position: 'absolute',
                            left: CANVAS_WIDTH / 2 - 100,
                            bottom: 0, // Pinned flush to the bottom
                            width: 200,
                            height: 200,
                            pointerEvents: 'none',
                            backgroundSize: 'contain',
                            backgroundRepeat: 'no-repeat',
                            backgroundColor: 'transparent',
                            zIndex: 20 // Player on top of everything
                        }}
                    >
                        <img
                            src={playerAnimGif}
                            alt="Player"
                            style={{
                                width: '100%',
                                height: '100%',
                                objectFit: 'contain',
                                filter: `drop-shadow(0px 10px 12px rgba(0, 0, 0, 0.6)) grayscale(${Math.max(0, (5 - gameState.lives) * 20)}%)`,
                                position: 'absolute',
                                top: 0,
                                left: 0
                            }}
                        />
                        {/* Orange-Red Damage Overlay synchronized to GIF frames */}
                        <img
                            src={playerAnimGif}
                            alt="Damage Overlay Mask"
                            style={{
                                width: '100%',
                                height: '100%',
                                objectFit: 'contain',
                                position: 'absolute',
                                top: 0,
                                left: 0,
                                pointerEvents: 'none',
                                mixBlendMode: 'multiply',
                                // CSS magic to wash out the image entirely into a dense orange-red color
                                filter: 'brightness(0) invert(0.6) sepia(1) saturate(10000%) hue-rotate(-10deg)',
                                opacity: Math.max(0, (5 - gameState.lives) * 0.25)
                            }}
                        />
                    </div>
                )}



                {/* Stinger Transition Overlay */}
                {gameState.isStingerPlaying && (
                    <video
                        src={stingerVideoMp4}
                        autoPlay
                        onEnded={handleStingerEnded}
                        playsInline
                        style={{
                            position: 'absolute',
                            top: 0,
                            left: 0,
                            width: '100%',
                            height: '100%',
                            objectFit: 'cover',
                            zIndex: 30
                        }}
                    />
                )}

                {/* Try Again Stinger Transition Overlay */}
                {gameState.isRestartStingerPlaying && (
                    <video
                        src={tryAgainStingerVideoMp4}
                        autoPlay
                        onEnded={handleRestartStingerEnded}
                        playsInline
                        style={{
                            position: 'absolute',
                            top: 0,
                            left: 0,
                            width: '100%',
                            height: '100%',
                            objectFit: 'cover',
                            zIndex: 30
                        }}
                    />
                )}

                {/* Start Screen (Attract Overlay with Video) */}
                {!gameState.isGameStarted && !gameState.isStingerPlaying && !gameState.isGameOver && (
                    <div className="game-over-screen" style={{
                        background: 'rgba(0,0,0,0)',
                        overflow: 'hidden' // Ensure video stays within bounds
                    }}>
                        {/* Main Start Video (Center - Full Background) */}
                        <video
                            src={startVideoMp4}
                            autoPlay
                            loop
                            muted
                            playsInline
                            style={{
                                position: 'absolute',
                                top: 0,
                                left: 0,
                                width: '100%',
                                height: '100%',
                                objectFit: 'cover',
                                zIndex: 0,
                                opacity: 1
                            }}
                        />

                        {/* Background Bubbles 1 (Left Flank Overlay) */}
                        <video
                            src={bubblesVideoMp4}
                            autoPlay
                            loop
                            muted
                            playsInline
                            style={{
                                position: 'absolute',
                                top: 0,
                                left: 0,
                                width: '25%',
                                height: '100%',
                                objectFit: 'cover',
                                zIndex: 1,
                                mixBlendMode: 'screen', // Makes the black background of the video transparent
                                opacity: 0.8
                            }}
                        />

                        {/* Background Bubbles 2 (Right Flank Overlay) */}
                        <video
                            src={bubblesVideoMp4} // We can continue to use the same bubbles video or import levelchange-bubbles2.mp4
                            autoPlay
                            loop
                            muted
                            playsInline
                            style={{
                                position: 'absolute',
                                top: 0,
                                right: 0,
                                width: '25%',
                                height: '100%',
                                objectFit: 'cover',
                                transform: 'scaleX(-1)', // Flip horizontally for symmetry
                                zIndex: 1,
                                mixBlendMode: 'screen',
                                opacity: 0.8
                            }}
                        />
                        <button
                            onClick={handleStartGame}
                            className="restart-btn" // Keep for text styles
                            style={{
                                zIndex: 10,
                                position: 'absolute',
                                bottom: '25%',
                                transform: 'scale(0.9)', // Main button is quite large, let's scale it to fit
                                backgroundImage: `url(${mainButtonSprite})`,
                                backgroundSize: 'contain',
                                backgroundRepeat: 'no-repeat',
                                backgroundPosition: 'center',
                                backgroundColor: 'transparent',
                                border: 'none',
                                width: '400px', // Approximate dimensions to hold the new asset properly
                                height: '120px',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                paddingBottom: '10px', // Adjust text to sit perfectly in the center of the graphic
                                color: 'white', // Ensure text pops over the graphic
                                textShadow: '2px 2px 0 #000, -1px -1px 0 #000, 1px -1px 0 #000, -1px 1px 0 #000, 1px 1px 0 #000'
                            }}
                        >
                            PRESS START
                        </button>

                        {/* Pulsating animation style injected */}
                        <style>
                            {`
                                @keyframes pulsate {
                                    0% { opacity: 0.3; text-shadow: 0 0 5px #fff; }
                                    50% { opacity: 1; text-shadow: 0 0 20px #fff, 0 0 30px #ff00ff; }
                                    100% { opacity: 0.3; text-shadow: 0 0 5px #fff; }
                                }
                            `}
                        </style>

                        {/* Web Graphic at Bottom (removed to let video shine) */}
                    </div>
                )}

                {/* Victory Video Overlay */}
                {gameState.isVictoryPlaying && (
                    <div className="game-over-screen" style={{
                        background: 'rgba(0,0,0,0)',
                        overflow: 'hidden',
                        zIndex: 55 // Above standard game over screens
                    }}>
                        <video
                            src={victoryLoopMp4}
                            autoPlay
                            loop
                            muted
                            playsInline
                            style={{
                                position: 'absolute',
                                top: 0,
                                left: 0,
                                width: '100%',
                                height: '100%',
                                objectFit: 'cover',
                                zIndex: 0,
                                opacity: 1
                            }}
                        />

                        <img
                            src={greatJobGif}
                            alt="Great Job!"
                            style={{
                                maxWidth: '80%',
                                maxHeight: '300px',
                                objectFit: 'contain',
                                marginBottom: '20px',
                                zIndex: 10,
                                position: 'relative',
                                filter: 'drop-shadow(4px 4px 0 #000)'
                            }}
                        />
                    </div>
                )}

                {/* High Score Initials Entry Screen */}
                {gameState.isEnteringInitials && !gameState.isRestartStingerPlaying && !gameState.isVictoryPlaying && (
                    <>
                        <video
                            src={scoreboardScreenMp4}
                            autoPlay
                            loop
                            muted
                            playsInline
                            style={{
                                position: 'absolute',
                                top: 0,
                                left: 0,
                                width: '100%',
                                height: '100%',
                                objectFit: 'cover',
                                zIndex: 60
                            }}
                        />
                        <div className="game-over-screen" style={{
                            zIndex: 65,
                            backgroundColor: 'rgba(0,0,0,0.8)',
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            justifyContent: 'center'
                        }}>
                            <h2 style={{
                                color: '#facc15',
                                fontSize: '4.5rem',
                                marginBottom: '2rem',
                                textShadow: '4px 4px 0 #000',
                                fontFamily: "'Upheaval', sans-serif",
                                fontWeight: 'normal',
                                letterSpacing: '0.2em'
                            }}>
                                HIGH SCORE
                            </h2>
                            <p style={{
                                color: '#fff',
                                fontSize: '2.5rem',
                                marginBottom: '3rem',
                                textShadow: '2px 2px 0 #000',
                                fontFamily: "'Upheaval', sans-serif",
                                fontWeight: 'normal'
                            }}>
                                ENTER INITIALS
                            </p>
                            <div style={{
                                display: 'flex',
                                gap: '2rem',
                                marginBottom: '4rem'
                            }}>
                                {gameState.currentInitials.split('').map((char, i) => (
                                    <div key={i} style={{
                                        fontSize: '7rem',
                                        color: i === gameState.editingInitialIndex ? '#facc15' : '#fff',
                                        fontFamily: "'Upheaval', sans-serif",
                                        fontWeight: 'normal',
                                        textShadow: '4px 4px 0 #000',
                                        borderBottom: i === gameState.editingInitialIndex ? '6px solid #facc15' : '6px solid #fff',
                                        padding: '0 1rem',
                                        minWidth: '80px',
                                        textAlign: 'center'
                                    }}>
                                        {char}
                                    </div>
                                ))}
                            </div>
                            <p className="blink-text" style={{
                                color: '#facc15',
                                fontSize: '2rem',
                                textShadow: '2px 2px 0 #000',
                                fontFamily: "'Upheaval', sans-serif",
                                fontWeight: 'normal'
                            }}>
                                USE ARROWS TO SELECT & SPACE TO CONFIRM
                            </p>
                        </div>
                    </>
                )}

                {/* Final Leaderboard / Scoreboard Overlay */}
                {gameState.isLeaderboardPlaying && !gameState.isRestartStingerPlaying && !gameState.isVictoryPlaying && (
                    <>
                        <video
                            src={scoreboardScreenMp4}
                            autoPlay
                            loop
                            muted
                            playsInline
                            style={{
                                position: 'absolute',
                                top: 0,
                                left: 0,
                                width: '100%',
                                height: '100%',
                                objectFit: 'cover',
                                zIndex: 60
                            }}
                        />
                        <div className="game-over-screen" style={{
                            zIndex: 65,
                            backgroundColor: 'rgba(0,0,0,0.4)', // Slightly transparent so the flag shows behind it
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            justifyContent: 'center',
                            paddingTop: '1rem'
                        }}>
                            <h2 style={{
                                color: '#facc15',
                                fontSize: '4.5rem',
                                marginBottom: '1.5rem',
                                textShadow: '4px 4px 0 #000, 0 0 20px rgba(250, 204, 21, 0.5)',
                                fontFamily: "'Upheaval', sans-serif",
                                fontWeight: 'normal',
                                letterSpacing: '0.1em'
                            }}>
                                TOP SCORES
                            </h2>

                            <table style={{
                                color: '#fff',
                                margin: '0 0 1rem 0',
                                fontSize: '2.2rem',
                                borderSpacing: '0.2rem',
                                textShadow: '2px 2px 0 #000',
                                fontFamily: "'Upheaval', sans-serif",
                                fontWeight: 'normal'
                            }}>
                                <tbody>
                                    {leaderboard.map((entry, index) => (
                                        <tr key={index} style={{ color: '#fff' }}>
                                            <td style={{ textAlign: 'right', paddingRight: '1rem' }}>{index + 1}.</td>
                                            <td style={{ textAlign: 'left', letterSpacing: '0.2em' }}>{entry.initials}</td>
                                            <td style={{ textAlign: 'right', minWidth: '150px' }}>{entry.score.toString().padStart(6, '0')}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>



                            {(gameState.isGameOver || gameState.isVictoryPlaying) && (
                                gameState.isReadyToTally ? (
                                    <div
                                        onClick={handleRestart}
                                        className="blink-text pointer-cursor"
                                        style={{
                                            position: 'relative',
                                            width: '240px',
                                            height: '80px',
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            cursor: 'none'
                                        }}
                                    >
                                        <img
                                            src={mainButtonSprite}
                                            alt="Restart Button"
                                            style={{
                                                width: '100%',
                                                height: '100%',
                                                objectFit: 'contain',
                                                filter: 'drop-shadow(0px 5px 15px rgba(0, 0, 0, 0.5))'
                                            }}
                                        />
                                        <span style={{
                                            position: 'absolute',
                                            color: '#fff',
                                            fontFamily: "'Upheaval', sans-serif",
                                            fontSize: '1.8rem',
                                            textAlign: 'center',
                                            pointerEvents: 'none',
                                            textShadow: '2px 2px 0 #000'
                                        }}>
                                            TRY AGAIN
                                        </span>
                                    </div>
                                ) : (
                                    <div style={{ height: '100px' }}></div>
                                )
                            )}
                        </div>
                    </>
                )}

                {(gameState.isGameOver || (gameState.isVictoryPlaying && gameState.isTallying)) && !gameState.isRestartStingerPlaying && !gameState.isLeaderboardPlaying && !gameState.isEnteringInitials && (
                    <div className="game-over-screen" style={{
                        zIndex: 100,
                        backgroundColor: gameState.isVictoryPlaying ? 'transparent' : 'rgba(0,0,0,0.8)',
                        justifyContent: gameState.isVictoryPlaying ? 'flex-end' : 'center',
                        paddingBottom: gameState.isVictoryPlaying ? '10%' : '20px'
                    }}>
                        {!gameState.isVictoryPlaying && (
                            <img
                                src={gameOverImage}
                                alt="Cooked!"
                                style={{
                                    maxWidth: '80%',
                                    maxHeight: '300px',
                                    objectFit: 'contain',
                                    marginBottom: '20px',
                                    filter: 'drop-shadow(4px 4px 0 #000)'
                                }}
                            />
                        )}
                        <p style={{
                            fontSize: '3.5rem',
                            marginBottom: '20px',
                            fontFamily: "'Upheaval', sans-serif",
                            color: '#fff',
                            textShadow: '2px 2px 0 #000'
                        }}>SCORE: {displayScore.toString().padStart(6, '0')}</p>

                    </div>
                )}

                {/* Controls Removed */}
            </div>
        </div>
    );
};
