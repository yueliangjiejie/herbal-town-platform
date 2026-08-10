import Game from './components/Game.tsx';

import { ToastContainer } from 'react-toastify';
import starImg from '../assets/star.svg';
import helpImg from '../assets/help.svg';
// import { UserButton } from '@clerk/clerk-react';
// import { Authenticated, Unauthenticated } from 'convex/react';
// import LoginButton from './components/buttons/LoginButton.tsx';
import { useState } from 'react';
import ReactModal from 'react-modal';
import MusicButton from './components/buttons/MusicButton.tsx';
import Button from './components/buttons/Button.tsx';
import InteractButton from './components/buttons/InteractButton.tsx';
import FreezeButton from './components/FreezeButton.tsx';
import { MAX_HUMAN_PLAYERS } from '../convex/constants.ts';
import TownAtlasPanel from './components/TownAtlasPanel.tsx';
import CityCustomizationPanel from './components/CityCustomizationPanel.tsx';
import FoodMemoryPanel from './components/FoodMemoryPanel.tsx';

export default function Home() {
  const [helpModalOpen, setHelpModalOpen] = useState(false);
  const env = import.meta.env as unknown as Record<string, string | undefined>;
  const clinicBaseUrl = (env.VITE_CLINIC_URL ?? 'http://127.0.0.1:3000').replace(/\/$/, '');
  const canvasTownUrl = `${import.meta.env.BASE_URL}canvas-town/`;

  async function handleClinicEntry(sceneId: string) {
    const token = localStorage.getItem('token');
    if (!token) {
      window.location.href = `${clinicBaseUrl}/login?redirect=${encodeURIComponent('/clinic/entry')}&scene_id=${encodeURIComponent(sceneId)}&source=herbal-town`;
      return;
    }
    try {
      const apiBase = (env.VITE_TCM_API_URL ?? 'http://127.0.0.1:8000/api').replace(/\/$/, '');
      const response = await fetch(`${apiBase}/town/clinic-entry?scene_id=${encodeURIComponent(sceneId)}`, { method: 'POST', headers: { Authorization: `Bearer ${token}` } });
      const payload = (await response.json()) as { msg?: string; data?: { url?: string } };
      if (!response.ok || !payload.data?.url) throw new Error(payload.msg ?? 'entry failed');
      window.location.href = payload.data.url;
    } catch {
      window.location.href = `${clinicBaseUrl}/login?redirect=${encodeURIComponent('/clinic/entry')}&scene_id=${encodeURIComponent(sceneId)}&source=herbal-town`;
    }
  }
  return (
    <main className="relative flex min-h-screen flex-col items-center justify-between font-body game-background">
      <ReactModal
        isOpen={helpModalOpen}
        onRequestClose={() => setHelpModalOpen(false)}
        style={modalStyles}
        contentLabel="Help modal"
        ariaHideApp={false}
      >
        <div className="font-body">
          <h1 className="text-center text-6xl font-bold font-display game-title">Help</h1>
          <p>
            Welcome to AI town. AI town supports both anonymous <i>spectators</i> and logged in{' '}
            <i>interactivity</i>.
          </p>
          <h2 className="text-4xl mt-4">Spectating</h2>
          <p>
            Click and drag to move around the town, and scroll in and out to zoom. You can click on
            an individual character to view its chat history.
          </p>
          <h2 className="text-4xl mt-4">Interactivity</h2>
          <p>
            If you log in, you can join the simulation and directly talk to different agents! After
            logging in, click the "Interact" button, and your character will appear somewhere on the
            map with a highlighted circle underneath you.
          </p>
          <p className="text-2xl mt-2">Controls:</p>
          <p className="mt-4">Click to navigate around.</p>
          <p className="mt-4">
            To talk to an agent, click on them and then click "Start conversation," which will ask
            them to start walking towards you. Once they're nearby, the conversation will start, and
            you can speak to each other. You can leave at any time by closing the conversation pane
            or moving away. They may propose a conversation to you - you'll see a button to accept
            in the messages panel.
          </p>
          <p className="mt-4">
            AI town only supports {MAX_HUMAN_PLAYERS} humans at a time. If you're idle for five
            minutes, you'll be automatically removed from the simulation.
          </p>
        </div>
      </ReactModal>
      {/*<div className="p-3 absolute top-0 right-0 z-10 text-2xl">
        <Authenticated>
          <UserButton afterSignOutUrl="/ai-town" />
        </Authenticated>

        <Unauthenticated>
          <LoginButton />
        </Unauthenticated>
      </div> */}

      <div className="w-full lg:h-screen min-h-screen relative isolate overflow-hidden p-4 pt-8 sm:p-6 sm:pt-10 lg:p-8 lg:pt-10 shadow-2xl flex flex-col justify-start">
        <h1 className="mx-auto w-full py-2 text-left text-4xl font-black leading-normal tracking-wide game-title font-system sm:w-auto sm:text-center sm:text-8xl lg:text-9xl">
          本草药膳小镇
        </h1>

        <div className="mx-auto my-4 flex max-w-4xl flex-col items-center justify-center gap-3 text-center sm:flex-row sm:gap-5">
          <div className="text-base sm:text-xl md:text-2xl text-white leading-tight shadow-solid">
            百草、节气、药膳与经方学习的互动小镇。
          {/* <Unauthenticated>
            <div className="my-1.5 sm:my-0" />
            Log in to join the town
            <br className="block sm:hidden" /> and the conversation!
          </Unauthenticated> */}
          </div>
          <a
            href={canvasTownUrl}
            className="shrink-0 border-2 border-amber-300 bg-emerald-950/85 px-5 py-2 text-sm font-bold tracking-wide text-amber-200 shadow-[4px_4px_0_rgba(240,190,80,.45)] transition hover:-translate-y-0.5 hover:bg-emerald-900 focus:outline-none focus:ring-4 focus:ring-amber-100/60"
          >
            进入本草药膳漫游记 →
          </a>
        </div>

        <TownAtlasPanel onClinicEntry={(sceneId) => { void handleClinicEntry(sceneId); }} />

        <CityCustomizationPanel />

        <FoodMemoryPanel />

        <Game />

        <footer className="justify-end bottom-0 left-0 w-full flex items-center mt-4 gap-3 p-6 flex-wrap pointer-events-none">
          <div className="flex gap-4 flex-grow pointer-events-none">
            <FreezeButton />
            <MusicButton />
            <Button href="https://github.com/a16z-infra/ai-town" imgUrl={starImg}>
              Star
            </Button>
            <Button imgUrl={helpImg} onClick={() => { void handleClinicEntry('clinic'); }}>
              进入经方医馆
            </Button>
            <InteractButton />
            <Button imgUrl={helpImg} onClick={() => setHelpModalOpen(true)}>
              Help
            </Button>
          </div>
          <span className="px-3 text-xl font-bold tracking-wider text-white font-display">
            药膳小镇
          </span>
        </footer>
        <ToastContainer position="bottom-right" autoClose={2000} closeOnClick theme="dark" />
      </div>
    </main>
  );
}

const modalStyles = {
  overlay: {
    backgroundColor: 'rgb(0, 0, 0, 75%)',
    zIndex: 12,
  },
  content: {
    top: '50%',
    left: '50%',
    right: 'auto',
    bottom: 'auto',
    marginRight: '-50%',
    transform: 'translate(-50%, -50%)',
    maxWidth: '50%',

    border: '10px solid rgb(23, 20, 33)',
    borderRadius: '0',
    background: 'rgb(35, 38, 58)',
    color: 'white',
    fontFamily: '"Upheaval Pro", "sans-serif"',
  },
};
