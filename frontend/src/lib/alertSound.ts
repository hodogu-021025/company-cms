// 짧은 알림음 하나를 재생하는 도우미. <audio> 요소는 처음 울릴 때 한 번만 만든다.
// 브라우저는 사용자가 페이지와 한 번도 상호작용하기 전에는 소리를 막는다(NotAllowedError).
// 알림음은 부가 기능이라 그런 실패는 조용히 넘기고, 다음 알림 때 다시 시도한다.
export function createAlertSound(src: string): { play(volume?: number): void } {
  let audio: HTMLAudioElement | null = null;
  return {
    // volume: 0(무음)~1(최대). 생략하면 최대
    play(volume = 1) {
      try {
        if (audio === null) {
          audio = new Audio(src);
          audio.preload = "auto";
        }
        audio.volume = Math.min(1, Math.max(0, volume));
        // 앞선 알림음이 아직 나는 중이면 처음부터 다시 낸다
        audio.currentTime = 0;
        const playing = audio.play();
        if (playing) {
          playing.catch(() => {
            // 자동 재생 차단 등: 다음 알림 때 다시 시도한다
          });
        }
      } catch {
        // 오디오를 지원하지 않는 환경(테스트 등)에서는 아무것도 하지 않는다
      }
    },
  };
}
