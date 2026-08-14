import { useCallback, useEffect, useState } from 'react';
import volumeImg from '../../../assets/volume.svg';
import { sound } from '@pixi/sound';
import Button from './Button';
import { useQuery } from 'convex/react';
import { api } from '../../../convex/_generated/api';
import { toast } from 'react-toastify';

export default function MusicButton() {
  const musicUrl = useQuery(api.music.getBackgroundMusic);
  const [isPlaying, setPlaying] = useState(false);
  const fallbackMusicUrl = `${import.meta.env.BASE_URL}assets/background.mp3`;

  useEffect(() => {
    const resolvedUrl = musicUrl
      ? musicUrl.startsWith('/ai-town/')
        ? `${import.meta.env.BASE_URL}${musicUrl.slice('/ai-town/'.length)}`
        : musicUrl
      : fallbackMusicUrl;
    if (sound.exists('background')) sound.remove('background');
    sound.add('background', resolvedUrl).loop = true;
  }, [musicUrl]);

  const flipSwitch = async () => {
    try {
      if (isPlaying) {
        sound.stop('background');
      } else {
        if (!sound.exists('background')) {
          sound.add('background', fallbackMusicUrl).loop = true;
        }
        await sound.play('background');
      }
      setPlaying(!isPlaying);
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
        onClick={() => void flipSwitch()}
        title="播放或关闭背景音乐（快捷键 M）"
        imgUrl={volumeImg}
      >
        {isPlaying ? '关闭音乐' : '开启音乐'}
      </Button>
    </>
  );
}
