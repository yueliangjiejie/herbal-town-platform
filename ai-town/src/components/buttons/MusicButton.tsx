import { useCallback, useEffect, useRef, useState } from 'react';
import volumeImg from '../../../assets/volume.svg';
import Button from './Button';
import { useQuery } from 'convex/react';
import { api } from '../../../convex/_generated/api';
import { toast } from 'react-toastify';

export default function MusicButton() {
  const musicUrl = useQuery(api.music.getBackgroundMusic);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setPlaying] = useState(false);
  const fallbackMusicUrl = `${import.meta.env.BASE_URL}assets/background.mp3`;

  useEffect(() => {
    const resolvedUrl = musicUrl
      ? musicUrl.startsWith('/ai-town/')
        ? `${import.meta.env.BASE_URL}${musicUrl.slice('/ai-town/'.length)}`
        : musicUrl
      : fallbackMusicUrl;
    const audio = new Audio(resolvedUrl);
    audio.loop = true;
    audio.preload = 'none';
    audio.volume = 0.45;
    audio.addEventListener('play', () => setPlaying(true));
    audio.addEventListener('pause', () => setPlaying(false));
    audioRef.current = audio;
    return () => {
      audio.pause();
      audioRef.current = null;
    };
  }, [musicUrl]);

  const flipSwitch = async () => {
    try {
      const audio = audioRef.current;
      if (!audio) throw new Error('audio not ready');
      if (isPlaying) {
        audio.pause();
      } else {
        await audio.play();
      }
    } catch {
      toast.error('背景音乐加载失败，请稍后重试');
    }
  };

  const handleKeyPress = useCallback(
    (event: { key: string }) => {
      if (event.key === 'm' || event.key === 'M') {
        void flipSwitch();
      }
    },
    [flipSwitch],
  );

  useEffect(() => {
    window.addEventListener('keydown', handleKeyPress);
    return () => window.removeEventListener('keydown', handleKeyPress);
  }, [handleKeyPress]);

  return (
    <>
      <Button
        plain
        onClick={() => void flipSwitch()}
        title="播放或关闭背景音乐（快捷键 M）"
        imgUrl={volumeImg}
      >
        <span className="town-footer-label town-footer-label-wide">{isPlaying ? '关闭音乐' : '开启音乐'}</span>
        <span className="town-footer-label town-footer-label-compact">音乐</span>
      </Button>
    </>
  );
}
