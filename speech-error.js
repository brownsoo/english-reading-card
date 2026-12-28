// 음성인식 오류·환경별 안내. DOM과 Web Speech API에 의존하지 않는 순수 로직이다.
(function (root) {
  const IOS_NON_SAFARI = /CriOS|FxiOS|EdgiOS|OPiOS|KAKAOTALK|NAVER|Line\/|Instagram|FBAN|FBAV|Claude/i;

  // iOS에서는 Safari 앱 밖(Chrome, 인앱 브라우저, 홈 화면 웹앱)에서 음성인식이 막히는 경우가 많아 환경을 먼저 구분한다.
  function detectEnv(nav, win) {
    const n = nav ?? (typeof navigator !== 'undefined' ? navigator : {});
    const w = win ?? (typeof window !== 'undefined' ? window : {});
    const ua = n.userAgent || '';
    const isIOS = /iPad|iPhone|iPod/.test(ua) || (n.platform === 'MacIntel' && (n.maxTouchPoints || 0) > 1);
    const isIOSInApp = isIOS && (IOS_NON_SAFARI.test(ua) || !/Safari\//.test(ua));
    const isIOSStandalone = isIOS && (n.standalone === true || !!w.matchMedia?.('(display-mode: standalone)')?.matches);
    return { isIOS, isIOSInApp, isIOSStandalone };
  }

  // 오류 코드와 실행 환경에 따라 아이가 볼 짧은 문구(say), 부모님용 상세 안내(note), 수동 채점 노출 여부(canHand)를 돌려준다.
  function describe(error, env = {}) {
    const restrictedIOS = !!(env.isIOSInApp || env.isIOSStandalone);

    if (error === 'unsupported') {
      return {
        say: '이 브라우저에서는 음성인식을 쓸 수 없어요.',
        note: env.isIOS
          ? '아이폰에서는 Chrome이나 앱 안 브라우저 대신 Safari에서 직접 열어 주세요. 계속 안 되면 어른이 채점하기를 써 주세요.'
          : '이 브라우저에서는 음성인식을 쓸 수 없어요. Chrome이나 Safari에서 열거나 어른이 채점하기를 써 주세요.',
        canHand: true,
        code: 'unsupported'
      };
    }

    if (error === 'not-allowed') {
      return {
        say: '마이크 권한을 확인해 주세요.',
        note: restrictedIOS
          ? '아이폰에서는 Chrome·앱 안 브라우저·홈 화면 아이콘 대신 Safari에서 직접 열어 주세요. (오류: not-allowed)'
          : '방금 마이크를 허용했다면 빨간 버튼을 한 번 더 눌러 주세요. 계속 안 되면 Safari 주소창 왼쪽 메뉴 → 웹사이트 설정에서 마이크를 "허용"으로 바꿔 주세요. (오류: not-allowed)',
        canHand: true,
        code: 'not-allowed'
      };
    }

    if (error === 'service-not-allowed') {
      return {
        say: env.isIOS ? '아이폰 받아쓰기 설정을 확인해 주세요.' : '음성인식 서비스를 쓸 수 없어요.',
        note: restrictedIOS
          ? '아이폰에서는 Chrome·앱 안 브라우저·홈 화면 아이콘에서 음성인식이 막혀요. Safari에서 직접 열어 주세요. (오류: service-not-allowed)'
          : env.isIOS
            ? '마이크 권한이 켜져 있어도 아이폰 받아쓰기가 꺼져 있거나 꼬이면 이 오류가 나요. 설정 → 일반 → 키보드 → 받아쓰기 활성화를 껐다가 다시 켜 보고, 개인정보 보호 및 보안 → 음성 인식도 확인해 주세요. (오류: service-not-allowed)'
            : '이 브라우저나 환경에서는 음성인식 서비스가 막혀 있어요. (오류: service-not-allowed)',
        canHand: true,
        code: 'service-not-allowed'
      };
    }

    if (error === 'audio-capture') {
      return {
        say: '마이크를 잠시 잡지 못했어요. 한 번 더 눌러 볼까요?',
        note: '들어 보기 직후이거나 에어팟·블루투스·다른 앱이 마이크를 쓰고 있을 때 잠깐 생길 수 있어요. 빨간 버튼을 한 번 더 눌러 주세요. (오류: audio-capture)',
        canHand: true,
        code: 'audio-capture'
      };
    }

    if (error === 'start') {
      return {
        say: '마이크를 다시 준비하고 있어요. 한 번 더 눌러 주세요.',
        note: '방금 전 녹음이 완전히 끝나지 않았을 수 있어요. 빨간 버튼을 한 번 더 눌러 주세요. (오류: start)',
        canHand: true,
        code: 'start'
      };
    }

    if (error === 'network') {
      return {
        say: '인터넷 연결이 약해서 듣지 못했어요. 다시 눌러 주세요.',
        note: '',
        canHand: false,
        code: 'network'
      };
    }

    return {
      say: '목소리가 안 들렸어요. 조금 더 크게 읽어 볼까요?',
      note: '',
      canHand: false,
      code: error || 'no-speech'
    };
  }

  root.SpeechError = { detectEnv, describe };
})(typeof window === 'undefined' ? globalThis : window);
