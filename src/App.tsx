import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ArcadeGame } from './components/game/ArcadeGame';
import startupVideoMp4 from './assets/startup_video.mp4';
import './index.css';

function App() {
    const [isIntroPlaying, setIsIntroPlaying] = useState(true);

    useEffect(() => {
        const enterFullscreen = async () => {
            try {
                if (document.documentElement.requestFullscreen) {
                    await document.documentElement.requestFullscreen();
                }
            } catch (err) {
                console.log("Could not auto-request fullscreen, user interaction may be required.");
            }
        };

        // Auto-fullscreen on load
        enterFullscreen();

        // As a fallback for strict browsers, also listen for the first click to trigger it
        const handleFirstInteraction = () => {
            enterFullscreen();
            document.removeEventListener('click', handleFirstInteraction);
        };
        document.addEventListener('click', handleFirstInteraction);

        return () => {
            document.removeEventListener('click', handleFirstInteraction);
        }
    }, []);

    return (
        <div style={{ width: '100vw', height: '100vh', overflow: 'hidden', backgroundColor: 'black' }}>
            {isIntroPlaying ? (
                <video
                    src={startupVideoMp4}
                    autoPlay
                    muted={false} /* Let audio play */
                    onEnded={() => setIsIntroPlaying(false)}
                    style={{
                        width: '100%',
                        height: '100%',
                        objectFit: 'contain', /* contain to avoid cropping the company logo or stinger */
                        backgroundColor: 'black',
                        cursor: 'none'
                    }}
                    onClick={() => setIsIntroPlaying(false)} /* Allow click to skip */
                />
            ) : (
                <ArcadeGame onClose={() => { }} />
            )}
        </div>
    );
}

const container = document.getElementById('root');
if (container) {
    const root = createRoot(container);
    root.render(<App />);
}
