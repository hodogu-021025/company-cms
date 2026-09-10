import { useEffect, useRef, useState, type CSSProperties } from "react";
import { useTheme } from "../theme/ThemeContext";

interface LocationMapProps {
  address: string;
  // 마커 말풍선에 표시할 이름
  label: string;
  height?: number;
  style?: CSSProperties;
}

// 카카오맵 JavaScript 키. 브라우저에 노출되는 공개 키이며 Kakao Developers 에 등록한 도메인에서만 동작한다.
// 로컬: frontend/.env.local, 운영: CI 가 Docker build-arg 로 주입 (.github/workflows/ci.yml, frontend/Dockerfile).
const KAKAO_KEY: string | undefined = import.meta.env.VITE_KAKAO_MAP_KEY;

// 카카오 SDK 는 전역 kakao 객체로 들어온다. 필요한 최소 형태만 선언해 둔다.
declare global {
  interface Window {
    kakao?: {
      maps: {
        load: (cb: () => void) => void;
        LatLng: new (lat: number, lng: number) => unknown;
        Map: new (el: HTMLElement, options: { center: unknown; level: number }) => { setCenter: (p: unknown) => void };
        Marker: new (options: { map: unknown; position: unknown }) => unknown;
        CustomOverlay: new (options: { map: unknown; position: unknown; content: string; yAnchor: number }) => unknown;
        services: {
          Status: { OK: string };
          Geocoder: new () => {
            addressSearch: (addr: string, cb: (result: { x: string; y: string }[], status: string) => void) => void;
          };
        };
      };
    };
  }
}

let sdkPromise: Promise<void> | null = null;
function loadKakaoSdk(key: string): Promise<void> {
  if (window.kakao?.maps) return Promise.resolve();
  if (!sdkPromise) {
    sdkPromise = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = `https://dapi.kakao.com/v2/maps/sdk.js?appkey=${encodeURIComponent(key)}&autoload=false&libraries=services`;
      script.async = true;
      script.onload = () => resolve();
      script.onerror = () => {
        sdkPromise = null;
        reject(new Error("카카오맵 SDK 를 불러오지 못했습니다."));
      };
      document.head.appendChild(script);
    });
  }
  return sdkPromise;
}

// 오시는 길 지도. VITE_KAKAO_MAP_KEY 가 있으면 카카오맵(주소 → 좌표 변환 후 마커 + 말풍선),
// 없거나 로드에 실패하면 키가 필요 없는 구글맵 임베드로 대신 보여준다.
export function LocationMap({ address, label, height = 320, style }: LocationMapProps) {
  const { theme } = useTheme();
  const mapRef = useRef<HTMLDivElement>(null);
  const [kakaoFailed, setKakaoFailed] = useState(false);
  const useKakao = Boolean(KAKAO_KEY) && !kakaoFailed;

  useEffect(() => {
    if (!useKakao || !KAKAO_KEY) return;
    let cancelled = false;
    loadKakaoSdk(KAKAO_KEY)
      .then(() => {
        const kakao = window.kakao;
        const container = mapRef.current;
        if (!kakao || !container || cancelled) return;
        kakao.maps.load(() => {
          if (cancelled) return;
          new kakao.maps.services.Geocoder().addressSearch(address, (result, status) => {
            if (cancelled) return;
            if (status !== kakao.maps.services.Status.OK || result.length === 0) {
              setKakaoFailed(true);
              return;
            }
            const position = new kakao.maps.LatLng(Number(result[0].y), Number(result[0].x));
            const map = new kakao.maps.Map(container, { center: position, level: 3 });
            new kakao.maps.Marker({ map, position });
            new kakao.maps.CustomOverlay({
              map,
              position,
              yAnchor: 2.2,
              content:
                `<div style="padding:6px 12px;border-radius:8px;background:#111827;color:#fff;font-size:13px;font-weight:600;` +
                `box-shadow:0 4px 12px rgba(0,0,0,.25);white-space:nowrap">${label}</div>`,
            });
          });
        });
      })
      .catch(() => {
        if (!cancelled) setKakaoFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [useKakao, address, label]);

  const frame: CSSProperties = {
    width: "100%",
    height,
    borderRadius: 12,
    overflow: "hidden",
    border: "1px solid var(--color-border)",
    backgroundColor: "var(--color-button-bg)",
    ...style,
  };

  if (useKakao) {
    return <div ref={mapRef} role="img" aria-label={`${label} 위치 지도`} style={frame} />;
  }

  // 구글맵 임베드는 키 없이 동작한다. 다크모드에서는 지도 자체를 어둡게 할 수 없어 살짝 톤을 낮춘다.
  const src = `https://www.google.com/maps?q=${encodeURIComponent(address)}&output=embed&hl=ko&z=17`;
  return (
    <div style={frame}>
      <iframe
        title={`${label} 위치 지도`}
        src={src}
        width="100%"
        height={height}
        style={{ border: 0, display: "block", filter: theme === "dark" ? "brightness(0.85) contrast(1.05)" : "none" }}
        loading="lazy"
        referrerPolicy="no-referrer-when-downgrade"
        allowFullScreen
      />
    </div>
  );
}
