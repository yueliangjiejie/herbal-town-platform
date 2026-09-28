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
  // 云端曲目加载失败时静默降级到本地曲目；本地曲目也失败时每次会话只提示一次
  const [degraded, setDegraded] = useState(false);
  const wantPlayRef = useRef(false);
  const notifiedRef = useRef(false);
  const fallbackMusicUrl = `${import.meta.env.BASE_URL}assets/background-new.mp3?v=20260928-4404dfa`;

  useEffect(() => {
    const chosenUrl = !musicUrl || degraded ? fallbackMusicUrl : musicUrl;
    const resolvedUrl = chosenUrl.startsWith('/ai-town/')
      ? `${import.meta.env.BASE_URL}${chosenUrl.slice('/ai-town/'.length)}`
      : chosenUrl;
    const audio = new Audio(resolvedUrl);
    audio.loop = true;
    audio.preload = 'none';
    audio.volume = 0.45;
    audio.addEventListener('play', () => setPlaying(true));
    audio.addEventListener('pause', () => setPlaying(false));
    audio.addEventListener('error', () => {
      if (chosenUrl !== fallbackMusicUrl) {
        setDegraded(true);
        return;
      }
      if (!notifiedRef.current) {
        notifiedRef.current = true;
        wantPlayRef.current = false;
        setPlaying(false);
        toast.error('背景音乐暂时无法播放');
      }
    });
    audioRef.current = audio;
    if (wantPlayRef.current) {
      audio.play().catch(() => {
        // 加载/解码失败由上方 error 监听统一降级
      });
    }
    return () => {
      audio.pause();
      audioRef.current = null;
    };
  }, [musicUrl, degraded, fallbackMusicUrl]);

  const flipSwitch = async () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (isPlaying) {
      wantPlayRef.current = false;
      audio.pause();
      return;
    }
    wantPlayRef.current = true;
    try {
      await audio.play();
    } catch {
      // 播放被拒绝或加载失败时，error 监听会降级曲目；最终失败仅提示一次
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
