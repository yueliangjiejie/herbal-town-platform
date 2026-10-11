import { useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';

type CityStyle = 'mountain' | 'water-town' | 'ancient-city' | 'plain' | 'custom';

type CityProfile = {
  hometown: string;
  province: string;
  style: CityStyle;
  landmarks: string[];
  generated_at: string;
};

type CityAsset = {
  id: number;
  city_id: string;
  hometown: string;
  province: string;
  description: string;
  width: number;
  height: number;
  tiles_w: number;
  tiles_h: number;
  walkable: number[][];
  collision_available: boolean;
  features: string[];
  npc_spawns: Array<{ id: string; name: string; x: number; y: number }>;
  public_ready: boolean;
  map_image: string | null;
};

type Landmark = { label: string; x: number; y: number; icon: string };
type ApprovedMemory = { id: number; hometown: string; title: string; status: number; share_consent: boolean };
type PublicCard = { slug: string; url: string; hometown: string; map_image: string };
type MyCard = { slug: string; url: string; city_id: string; revoked: boolean; available: boolean };

const API_BASE = ((import.meta.env as unknown as Record<string, string | undefined>).VITE_TCM_API_URL ?? 'http://127.0.0.1:8000/api').replace(/\/$/, '');
const STORAGE_KEY = 'herbal-town-city-profile-v1';

const STYLE_OPTIONS: Array<{ id: CityStyle; label: string; description: string; colors: [string, string] }> = [
  { id: 'water-town', label: '水乡清润', description: '河流、湖泊与桥巷', colors: ['#3d9da1', '#d8e8cb'] },
  { id: 'mountain', label: '山野本草', description: '山脉、林地与药田', colors: ['#5a7c5c', '#e7cb83'] },
  { id: 'ancient-city', label: '古城文脉', description: '城墙、街巷与古籍', colors: ['#8b5d47', '#e9c17b'] },
  { id: 'plain', label: '平原田园', description: '田畴、村落与风物', colors: ['#b87848', '#e8dc9b'] },
  { id: 'custom', label: '我的设定', description: '自己定义家乡气质', colors: ['#7168a3', '#e6c877'] },
];

const DEFAULT_LANDMARKS: Record<CityStyle, string[]> = {
  'water-town': ['家乡老街', '临水码头', '本草桥', '四时食坊', '家乡入口'],
  mountain: ['北山药田', '山脚集市', '本草泉', '古道驿站', '家乡入口'],
  'ancient-city': ['古城门', '老字号街', '本草书院', '药膳茶楼', '家乡入口'],
  plain: ['田园村口', '风物集市', '百草坡', '四时灶台', '家乡入口'],
  custom: ['家乡老街', '记忆中的河', '本草小院', '家宴厨房', '家乡入口'],
};

const CITY_SUGGESTIONS = ['南宁', '防城港', '桂林', '玉林', '北京', '上海', '广州', '成都', '西安', '杭州', '济南', '昆明', '厦门', '苏州'];

function profileLandmarks(profile: CityProfile): Landmark[] {
  const labels = profile.landmarks.length ? profile.landmarks : DEFAULT_LANDMARKS[profile.style];
  return labels.slice(0, 5).map((label, index) => ({
    label,
    x: [18, 38, 62, 80, 50][index],
    y: [64, 34, 64, 35, 17][index],
    icon: ['门', '药', '食', '集', '家'][index],
  }));
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(value));
}

function readLocalProfile(): CityProfile | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) as CityProfile : null;
  } catch {
    return null;
  }
}

function NearViewportImage({ className, src, width, height, alt }: { className: string; src: string; width: number; height: number; alt: string }) {
  const hostRef = useRef<HTMLSpanElement>(null);
  const [nearViewport, setNearViewport] = useState(false);

  useEffect(() => {
    const host = hostRef.current;
    if (!host || nearViewport) return;
    if (!('IntersectionObserver' in window)) {
      setNearViewport(true);
      return;
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      setNearViewport(true);
      observer.disconnect();
    }, { rootMargin: '320px 0px' });
    observer.observe(host);
    return () => observer.disconnect();
  }, [nearViewport]);

  return <span ref={hostRef} className="city-lazy-image" style={{ aspectRatio: `${width} / ${height}` }}>
    {nearViewport && <img className={className} src={src} width={width} height={height} loading="lazy" decoding="async" alt={alt} draggable={false} onContextMenu={(event) => event.preventDefault()} />}
  </span>;
}

export default function CityCustomizationPanel() {
  const [hometown, setHometown] = useState('');
  const [province, setProvince] = useState('');
  const [style, setStyle] = useState<CityStyle>('water-town');
  const [landmarkDraft, setLandmarkDraft] = useState('');
  const [profile, setProfile] = useState<CityProfile | null>(() => readLocalProfile());
  const [notice, setNotice] = useState('输入家乡，生成一张只属于你的本草小镇像素名片。');
  const [saving, setSaving] = useState(false);
  const [cityAssets, setCityAssets] = useState<CityAsset[]>([]);
  const [selectedCityId, setSelectedCityId] = useState<string | null>(null);
  const [selectedFeature, setSelectedFeature] = useState<string | null>(null);
  const [approvedMemories, setApprovedMemories] = useState<ApprovedMemory[]>([]);
  const [selectedMemoryId, setSelectedMemoryId] = useState('');
  const [shareConsent, setShareConsent] = useState(false);
  const [publicCard, setPublicCard] = useState<PublicCard | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [myCards, setMyCards] = useState<MyCard[]>([]);
  const cardRef = useRef<SVGSVGElement>(null);

  const selectedStyle = STYLE_OPTIONS.find((item) => item.id === (profile?.style ?? style)) ?? STYLE_OPTIONS[0];
  const landmarks = useMemo(() => profile ? profileLandmarks(profile) : [], [profile]);
  const cityLabel = profile ? (profile.province ? `${profile.province} · ${profile.hometown}` : profile.hometown) : '我的家乡';
  const selectedAsset = useMemo(() => cityAssets.find((asset) => asset.city_id === selectedCityId) ?? cityAssets[0] ?? null, [cityAssets, selectedCityId]);
  const shareableAsset = cityAssets.find((asset) => asset.hometown === profile?.hometown && asset.public_ready && asset.map_image) ?? null;
  const shareableMemories = approvedMemories.filter((memory) => memory.hometown === profile?.hometown && memory.status === 2 && memory.share_consent);

  useEffect(() => {
    const localProfile = readLocalProfile();
    if (localProfile) {
      setHometown(localProfile.hometown);
      setProvince(localProfile.province);
      setStyle(localProfile.style);
      setLandmarkDraft(localProfile.landmarks.join('，'));
    }
    const token = localStorage.getItem('token');
    if (token) fetch(`${API_BASE}/town/city-profile`, { headers: { Authorization: `Bearer ${token}` } })
      .then((response) => response.ok ? response.json() as Promise<{ data: CityProfile | null }> : Promise.reject(new Error('profile unavailable')))
      .then((payload) => {
        if (!payload.data) return;
        setProfile(payload.data);
        setHometown(payload.data.hometown);
        setProvince(payload.data.province);
        setStyle(payload.data.style);
        localStorage.setItem(STORAGE_KEY, JSON.stringify(payload.data));
      })
      .catch(() => setNotice('家乡档案暂未同步，已保留本机生成和下载功能。'));
    if (token) fetch(`${API_BASE}/town/food-memories`, { headers: { Authorization: `Bearer ${token}` } })
      .then((response) => response.ok ? response.json() as Promise<{ data?: { items?: ApprovedMemory[] } }> : Promise.reject(new Error('memories unavailable')))
      .then((payload) => setApprovedMemories((payload.data?.items ?? []).filter((item) => item.status === 2 && item.share_consent)))
      .catch(() => setApprovedMemories([]));
    if (token) fetch(`${API_BASE}/town/share-cards`, { headers: { Authorization: `Bearer ${token}` } })
      .then((response) => response.ok ? response.json() as Promise<{ data?: { items?: MyCard[] } }> : Promise.reject(new Error('cards unavailable')))
      .then((payload) => setMyCards(payload.data?.items ?? []))
      .catch(() => setMyCards([]));
    fetch(`${API_BASE}/town/public/city-assets`)
      .then((response) => response.ok ? response.json() as Promise<{ data?: { items?: CityAsset[] } }> : Promise.reject(new Error('assets unavailable')))
      .then((payload) => {
        const items = (payload.data?.items ?? []).filter((item) => item.public_ready === true);
        setCityAssets(items);
        if (items.length) setSelectedCityId(items[0].city_id);
      })
      .catch(() => setCityAssets([]));
  }, []);

  function useCityAsset(asset: CityAsset) {
    const styleByCity: Record<string, CityStyle> = { nanning: 'water-town', fangchenggang: 'mountain', guilin: 'ancient-city', yulin: 'plain' };
    setHometown(asset.hometown);
    setProvince(asset.province);
    setStyle(styleByCity[asset.city_id] ?? 'custom');
    setLandmarkDraft(asset.features.slice(0, 5).join('，'));
    setNotice(`${asset.hometown}公开城市资产已带入名片编辑器。`);
  }

  function selectCityAsset(asset: CityAsset) {
    setSelectedCityId(asset.city_id);
    setSelectedFeature(null);
  }

  function renderAssetMiniMap(asset: CityAsset) {
    if (asset.map_image) return <NearViewportImage className="city-asset-minimap" src={asset.map_image} width={asset.width || 608} height={asset.height || 416} alt={`${asset.hometown}像素地图预览`} />;
    if (!asset.walkable.length || !asset.tiles_w || !asset.tiles_h) {
      return <div className="city-asset-empty-map"><span>◌</span><small>该资产为漫游场景 manifest，尚未提供碰撞网格</small></div>;
    }
    const blocked = asset.walkable.flatMap((row, y) => row.map((cell, x) => cell === 1 ? { x, y } : null).filter(Boolean) as Array<{ x: number; y: number }>);
    return <svg className="city-asset-minimap" viewBox={`0 0 ${asset.tiles_w} ${asset.tiles_h}`} role="img" aria-label={`${asset.hometown}城市网格预览`} preserveAspectRatio="none">
      <rect width={asset.tiles_w} height={asset.tiles_h} fill="#d9ebca" />
      {blocked.map((cell) => <rect key={`${cell.x}-${cell.y}`} x={cell.x} y={cell.y} width="1" height="1" fill="#275442" opacity=".82" />)}
      {asset.npc_spawns.map((spawn) => <g key={spawn.id} transform={`translate(${spawn.x + .5},${spawn.y + .5})`}><circle r=".8" fill="#f4c86c" stroke="#17241d" strokeWidth=".12" /><text y=".25" textAnchor="middle" fontSize=".55" fill="#17241d">人</text></g>)}
    </svg>;
  }

  function renderAssetJourneyMap(asset: CityAsset) {
    if (asset.map_image) return <NearViewportImage className="city-asset-journey-svg" src={asset.map_image} width={asset.width || 608} height={asset.height || 416} alt={`${asset.hometown}像素漫游地图`} />;
    if (!asset.walkable.length || !asset.tiles_w || !asset.tiles_h) {
      return <div className="city-asset-journey-empty"><span>◌</span><strong>漫游场景 manifest</strong><small>当前只有场景目录，没有可验证的碰撞网格；不会伪造 NPC 坐标。</small></div>;
    }
    const blocked = asset.walkable.flatMap((row, y) => row.map((cell, x) => cell === 1 ? { x, y } : null).filter(Boolean) as Array<{ x: number; y: number }>);
    return <svg className="city-asset-journey-svg" viewBox={`0 0 ${asset.tiles_w} ${asset.tiles_h}`} role="img" aria-label={`${asset.hometown}漫游预览`} preserveAspectRatio="none">
      <rect width={asset.tiles_w} height={asset.tiles_h} fill="#d9ebca" />
      {blocked.map((cell) => <rect key={`journey-${cell.x}-${cell.y}`} x={cell.x} y={cell.y} width="1" height="1" fill="#275442" opacity=".82" />)}
      {asset.npc_spawns.map((spawn) => <g key={spawn.id} transform={`translate(${spawn.x + .5},${spawn.y + .5})`} role="button" tabIndex={0} onClick={() => setSelectedFeature(spawn.name)}><circle r="1.15" fill="#f4c86c" stroke="#17241d" strokeWidth=".16" /><text y=".3" textAnchor="middle" fontSize=".65" fill="#17241d">人</text></g>)}
    </svg>;
  }

  async function syncProfile(next: CityProfile) {
    const token = localStorage.getItem('token');
    if (!token) return;
    const response = await fetch(`${API_BASE}/town/city-profile`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(next),
    });
    if (!response.ok) throw new Error('profile sync failed');
  }

  function generateProfile() {
    const city = hometown.trim();
    if (!city) {
      setNotice('先填入家乡名称，再生成像素名片。');
      return;
    }
    const landmarks = Array.from(new Set(landmarkDraft.split(/[，,、\n]/).map((item) => item.trim()).filter(Boolean))).slice(0, 5);
    const next: CityProfile = { hometown: city, province: province.trim(), style, landmarks: landmarks.length ? landmarks : DEFAULT_LANDMARKS[style], generated_at: new Date().toISOString() };
    setProfile(next);
    setPublicCard(null);
    setQrDataUrl('');
    setShareConsent(false);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    setLandmarkDraft('');
    setSaving(true);
    syncProfile(next).then(() => setNotice('名片已生成并同步到你的家乡档案。')).catch(() => setNotice('名片已生成；服务端暂不可用，已保存在本机。')).finally(() => setSaving(false));
  }

  function resetProfile() {
    setProfile(null);
    setHometown('');
    setProvince('');
    setStyle('water-town');
    setLandmarkDraft('');
    localStorage.removeItem(STORAGE_KEY);
    setNotice('已清除本机预览，可以重新选择家乡。');
    setPublicCard(null);
    setQrDataUrl('');
    setShareConsent(false);
  }

  async function createPublicCard() {
    const token = localStorage.getItem('token');
    if (!token) return setNotice('请先登录，再选择公开这张名片。游客仍可下载本机预览。');
    if (!shareableAsset || !shareConsent) return setNotice('请选择已审核城市素材，并明确勾选公开分享同意。');
    setSaving(true);
    try {
      const response = await fetch(`${API_BASE}/town/share-cards`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ city_id: shareableAsset.city_id, memory_id: selectedMemoryId ? Number(selectedMemoryId) : null, share_consent: true }),
      });
      const payload = await response.json() as { data?: PublicCard; msg?: string };
      if (!response.ok || !payload.data) throw new Error(payload.msg || '创建失败');
      setPublicCard(payload.data);
      setMyCards((cards) => [{slug: payload.data!.slug, url: payload.data!.url, city_id: shareableAsset.city_id, revoked: false, available: true}, ...cards]);
      setQrDataUrl(await QRCode.toDataURL(payload.data.url, { width: 240, margin: 2 }));
      setNotice('公开名片已创建。只有已审核内容进入链接；你可以随时撤回。');
    } catch (error) { setNotice(error instanceof Error ? error.message : '公开名片创建失败'); }
    finally { setSaving(false); }
  }

  async function revokePublicCard(slug: string) {
    const token = localStorage.getItem('token');
    if (!token) return;
    setSaving(true);
    try {
      const response = await fetch(`${API_BASE}/town/share-cards/${slug}`, { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } });
      if (!response.ok) throw new Error('撤回失败，请稍后重试');
      setMyCards((cards) => cards.map((card) => card.slug === slug ? {...card, revoked: true} : card));
      if (publicCard?.slug === slug) { setPublicCard(null); setQrDataUrl(''); }
      setShareConsent(false);
      setNotice('公开链接已撤回；原二维码和分享页不再可用。');
    } catch (error) { setNotice(error instanceof Error ? error.message : '撤回失败'); }
    finally { setSaving(false); }
  }

  function downloadCard() {
    if (!cardRef.current || !profile) return;
    const svgText = new XMLSerializer().serializeToString(cardRef.current);
    const svgBlob = new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);
    const image = new Image();
    image.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = 1600;
      canvas.height = 920;
      const context = canvas.getContext('2d');
      if (!context) return;
      context.fillStyle = '#f3e7c3';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      canvas.toBlob((blob) => {
        if (!blob) return;
        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = `${profile.hometown}-本草像素名片.png`;
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 1000);
      }, 'image/png');
      URL.revokeObjectURL(url);
    };
    image.src = url;
  }

  async function downloadPublicCard() {
    if (!publicCard || !qrDataUrl) return;
    try {
      // The source can be revoked after link creation; revalidate before exporting an image.
      const response = await fetch(`${API_BASE}/town/share-cards/${publicCard.slug}`, { cache: 'no-store' });
      if (!response.ok) throw new Error('原素材或名片已撤回，不能继续导出');
      const payload = await response.json() as { data: PublicCard };
      const loadImage = (src: string) => new Promise<HTMLImageElement>((resolve, reject) => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = () => reject(new Error('已审核地图暂时无法下载'));
        image.src = src;
      });
      const [map, qr] = await Promise.all([loadImage(payload.data.map_image), loadImage(qrDataUrl)]);
      const canvas = document.createElement('canvas');
      canvas.width = 1600;
      canvas.height = 1080;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('浏览器暂不支持图片导出');
      context.fillStyle = '#fff8e8';
      context.fillRect(0, 0, 1600, 1080);
      context.drawImage(map, 0, 0, 1600, 820);
      context.drawImage(qr, 24, 838, 220, 220);
      context.fillStyle = '#173f35';
      context.font = 'bold 48px sans-serif';
      context.fillText(`${payload.data.hometown} · 家乡像素名片`, 280, 912);
      context.font = '25px sans-serif';
      context.fillText(payload.data.url, 280, 970);
      context.fillText('文化学习 · 仅展示已审核内容', 280, 1022);
      canvas.toBlob((blob) => {
        if (!blob) return;
        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = `${payload.data.hometown}-已审核名片.png`;
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 1000);
      }, 'image/png');
    } catch (error) { setNotice(error instanceof Error ? error.message : '图片导出失败'); }
  }

  return (
    <section className="city-customizer" aria-label="家乡像素名片生成器">
      <div className="city-customizer-head">
        <div>
          <span className="town-kicker">MY HOMETOWN · 城市定制</span>
          <h2>把家乡做成一张可漫游的像素名片</h2>
          <p>{notice}</p>
        </div>
        {profile && <span className="city-sync-state">{saving ? '同步中…' : '已保存'}</span>}
      </div>
      <div className="city-customizer-grid">
        <form className="city-customizer-form" onSubmit={(event) => { event.preventDefault(); generateProfile(); }}>
          <label>家乡名称<input list="hometown-suggestions" value={hometown} onChange={(event) => setHometown(event.target.value)} placeholder="例如：成都、景德镇、我的家乡" maxLength={64} /></label>
          <datalist id="hometown-suggestions">{CITY_SUGGESTIONS.map((item) => <option key={item} value={item} />)}</datalist>
          <label>省 / 地区（可选）<input value={province} onChange={(event) => setProvince(event.target.value)} placeholder="例如：四川省" maxLength={64} /></label>
          <div className="city-style-label">选择家乡气质</div>
          <div className="city-style-grid">{STYLE_OPTIONS.map((option) => <button type="button" key={option.id} className={`city-style-option ${style === option.id ? 'is-selected' : ''}`} onClick={() => setStyle(option.id)}><span style={{ background: `linear-gradient(135deg, ${option.colors[0]}, ${option.colors[1]})` }} /><strong>{option.label}</strong><small>{option.description}</small></button>)}</div>
          <label>代表地标（可选，最多 5 个）<textarea value={landmarkDraft} onChange={(event) => setLandmarkDraft(event.target.value)} placeholder="用逗号分隔，例如：老街、河岸、山脚集市" maxLength={160} rows={2} /></label>
          <div className="city-customizer-actions"><button className="city-primary-button" type="submit">生成我的像素名片</button>{profile && <button className="city-ghost-button" type="button" onClick={resetProfile}>重新选择</button>}</div>
          <small className="city-safety-note">地图是艺术化学习场景，不用于真实导航；不会读取或展示问诊、舌脉等健康资料。</small>
        </form>
        <div className="city-card-preview">
          {profile ? <>
            <div className="city-card-toolbar"><span>像素名片预览 · {formatDate(profile.generated_at)}</span><button type="button" onClick={publicCard ? downloadPublicCard : downloadCard}>{publicCard ? '下载带二维码 PNG' : '下载 PNG'}</button></div>
            <svg ref={cardRef} className="city-card-svg" viewBox="0 0 800 460" role="img" aria-label={`${cityLabel}像素名片`} xmlns="http://www.w3.org/2000/svg">
              <defs><pattern id="pixel-grid" width="16" height="16" patternUnits="userSpaceOnUse"><path d="M16 0H0V16" fill="none" stroke="#ffffff" strokeOpacity=".12" /></pattern><linearGradient id="card-paper" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stopColor={selectedStyle.colors[1]} /><stop offset="1" stopColor="#fff8df" /></linearGradient></defs>
              <rect width="800" height="460" rx="8" fill="url(#card-paper)" /><rect x="20" y="20" width="520" height="420" rx="5" fill={selectedStyle.colors[0]} /><rect x="20" y="20" width="520" height="420" rx="5" fill="url(#pixel-grid)" /><path d="M40 294 C150 238 205 335 300 282 S440 212 522 255" fill="none" stroke="#d9ebca" strokeWidth="24" opacity=".48" /><path d="M42 298 C150 242 207 339 300 286 S440 216 522 259" fill="none" stroke="#f7df91" strokeWidth="4" strokeDasharray="8 10" opacity=".9" />
              <text x="48" y="62" fill="#fff7dc" fontSize="12" fontFamily="system-ui" letterSpacing="3">HERBAL TOWN · HOMETOWN EDITION</text><text x="48" y="108" fill="#fff7dc" fontSize="38" fontWeight="700" fontFamily="serif">{cityLabel}</text><text x="48" y="132" fill="#fff7dc" opacity=".75" fontSize="12" fontFamily="system-ui">我的家乡 · 本草研习地图</text>
              <text x="488" y="62" fill="#fff7dc" fontSize="12" textAnchor="middle" fontFamily="system-ui">北</text><text x="488" y="82" fill="#fff7dc" fontSize="22" textAnchor="middle">↑</text>
              <path d="M92 374 L168 334 L304 348 L420 322 L492 366" fill="none" stroke="#17241d" strokeWidth="3" strokeDasharray="4 7" opacity=".8" />
              {landmarks.map((landmark) => <g key={landmark.label} transform={`translate(${landmark.x * 5.1},${landmark.y * 4.9})`}><circle r="22" fill="#fff2ca" stroke="#17241d" strokeWidth="4" /><text y="7" textAnchor="middle" fontSize="19" fontWeight="700" fill="#17241d">{landmark.icon}</text><text y="39" textAnchor="middle" fontSize="11" fontWeight="700" fill="#fff7dc" stroke="#17241d" strokeWidth="3" paintOrder="stroke" fontFamily="system-ui">{landmark.label}</text></g>)}
              <rect x="566" y="20" width="214" height="420" rx="5" fill="#fffdf2" stroke="#17241d" strokeWidth="4" /><circle cx="730" cy="66" r="26" fill="#f4c64f" stroke="#17241d" strokeWidth="3" /><text x="730" y="71" textAnchor="middle" fontSize="14" fontWeight="700" fill="#17241d">本草</text><text x="592" y="102" fill="#d85b44" fontSize="11" fontFamily="system-ui" letterSpacing="2">HOMETOWN CARD</text><text x="592" y="137" fill="#17241d" fontSize="22" fontWeight="700" fontFamily="serif">{profile.hometown}</text><text x="592" y="164" fill="#66746c" fontSize="12" fontFamily="system-ui">{profile.province || '我的家乡'} · 像素漫游</text><line x1="592" y1="184" x2="754" y2="184" stroke="#17241d" strokeDasharray="2 7" /><text x="592" y="216" fill="#66746c" fontSize="11" fontFamily="system-ui">家乡气质</text><text x="592" y="240" fill="#17241d" fontSize="15" fontWeight="700" fontFamily="system-ui">{selectedStyle.label}</text><text x="592" y="273" fill="#66746c" fontSize="11" fontFamily="system-ui">名片地标</text><text x="592" y="299" fill="#17241d" fontSize="13" fontFamily="system-ui">{landmarks.slice(0, 3).map((item) => item.label).join(' · ')}</text><text x="592" y="350" fill="#d85b44" fontSize="12" fontFamily="system-ui">{formatDate(profile.generated_at)}</text><path d="M592 382h150M592 390h110M592 398h135" stroke="#17241d" strokeWidth="4" strokeDasharray="3 5" /><text x="592" y="426" fill="#aa483d" fontSize="11" fontWeight="700" fontFamily="system-ui">本机草稿 · 未经审核</text></svg>
            <div className="city-share-controls">
              <strong>发布家乡名片</strong><small>本机预览可自定义；公开链接仅能使用已审核城市素材和你本人已审核、同意分享的药膳记录。</small>
              {shareableAsset ? <>
                <label>药膳记忆（可选）<select value={selectedMemoryId} onChange={(event) => setSelectedMemoryId(event.target.value)}><option value="">只分享城市地图</option>{shareableMemories.map((memory) => <option key={memory.id} value={memory.id}>{memory.title}</option>)}</select></label>
                <label className="city-share-consent"><input type="checkbox" checked={shareConsent} onChange={(event) => setShareConsent(event.target.checked)} />我确认公开分享这张已审核城市名片</label>
                {!publicCard && <button type="button" disabled={!shareConsent || saving} onClick={createPublicCard}>创建可撤回的公开链接</button>}
              </> : <small>这座城市的图片或事实仍在审核，暂不能创建公开链接。</small>}
              {publicCard && <div className="city-share-result"><a href={publicCard.url} target="_blank" rel="noopener noreferrer">打开公开名片</a>{qrDataUrl && <img src={qrDataUrl} width="120" height="120" alt="公开名片二维码" />}<button type="button" onClick={() => navigator.clipboard.writeText(publicCard.url).then(() => setNotice('链接已复制')).catch(() => setNotice('复制失败，请打开链接手动复制'))}>复制链接</button><button type="button" disabled={saving} onClick={() => revokePublicCard(publicCard.slug)}>撤回名片</button></div>}
            </div>
          </> : <div className="city-card-empty"><div className="city-card-empty-mark">乡</div><h3>你的家乡，还没有被画出来</h3><p>填写城市并选择一种气质，系统会生成一张可保存、可分享的本草小镇像素名片。</p></div>}
        </div>
      </div>
      {!!myCards.length && <div className="city-share-controls"><strong>我创建的公开名片</strong>{myCards.map((card) => <div key={card.slug} className="city-share-result"><span>{card.city_id} · {card.revoked ? '已撤回' : card.available ? '公开中' : '原内容失效，链接已停止公开'}</span>{!card.revoked && <>{card.available && <a href={card.url} target="_blank" rel="noopener noreferrer">查看</a>}<button type="button" disabled={saving} onClick={() => revokePublicCard(card.slug)}>撤回</button></>}</div>)}</div>}
      {!!cityAssets.length && <div className="city-asset-library" aria-label="已公开城市地图">
        <div className="city-asset-library-head"><div><span className="town-kicker">PUBLISHED CITY MAPS · 城市漫游</span><h3>已公开城市地图</h3><p>这里仅展示已完成来源、事实、版权、去水印与运营审核的城市内容。</p></div></div>
        <div className="city-asset-grid">{cityAssets.map((asset) => <article key={asset.city_id} className={`city-asset-card ${selectedAsset?.city_id === asset.city_id ? 'is-selected' : ''}`}>
          <div className="city-asset-map">{renderAssetMiniMap(asset)}</div>
          <div className="city-asset-copy"><div className="city-asset-title"><h4>{asset.hometown}</h4><small>{asset.province}</small></div><p>{asset.description}</p><div className="city-asset-tags">{asset.features.slice(0, 4).map((feature) => <span key={feature}>{feature}</span>)}</div><button type="button" className="city-asset-explore" onClick={() => selectCityAsset(asset)}>打开漫游预览</button><button type="button" className="city-asset-use" onClick={() => useCityAsset(asset)}>带入名片编辑</button></div>
        </article>)}</div>
        {selectedAsset && <div className="city-asset-journey" aria-label={`${selectedAsset.hometown}漫游预览`}><div className="city-asset-journey-map">{renderAssetJourneyMap(selectedAsset)}</div><div className="city-asset-journey-copy"><span className="town-kicker">CITY JOURNEY · 只读漫游</span><h4>{selectedAsset.hometown}</h4><p>{selectedFeature ? `已选择场景：${selectedFeature}。` : '选择一个场景标签，查看对应的学习入口。'}</p><div className="city-asset-scene-list">{selectedAsset.features.map((feature) => <button type="button" key={feature} className={selectedFeature === feature ? 'is-selected' : ''} onClick={() => setSelectedFeature(feature)}>{feature}</button>)}</div><small>{selectedAsset.npc_spawns.length ? `地图包含 ${selectedAsset.npc_spawns.length} 个 NPC 互动点。` : '当前城市没有公开 NPC 互动点。'} 进入医馆时使用同域一次性票据。</small></div></div>}
      </div>}
    </section>
  );
}
