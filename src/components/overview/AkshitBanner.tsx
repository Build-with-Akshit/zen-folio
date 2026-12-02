import process from 'node:process';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Box, Text, useInput, useStdout } from 'ink';
import {
  type BannerFrameState,
  buildBannerIntroFrames,
  buildBannerPulseFrames,
  buildBannerRows,
  FULL_BANNER_HEIGHT,
  FULL_BANNER_WIDTH,
  STANDARD_BANNER_WIDTH,
  supportsTruecolor,
} from '../../banner.js';
import type { Theme } from '../../types.js';

interface AkshitBannerProps {
  theme: Theme;
  tier: 'standard' | 'full';
  noGlow?: boolean;
  noAnim?: boolean;
  isTabActive?: boolean;
  introEnabled?: boolean;
  onIntroComplete?: () => void;
  activityGlowFactor?: number;
  telemetryPulseKey?: number;
  sizeKey?: string;
}

const FRAME_INTERVAL_MS = 46;

const AkshitBannerInner: React.FC<AkshitBannerProps> = ({
  theme,
  tier,
  noGlow = false,
  noAnim = false,
  isTabActive = true,
  introEnabled = false,
  onIntroComplete,
  activityGlowFactor = 1,
  telemetryPulseKey = 0,
  sizeKey = '',
}) => {
  const { stdout } = useStdout();
  const noColor = Boolean(process.env.NO_COLOR);
  const truecolor = supportsTruecolor(stdout);
  const animEligible = !noAnim && truecolor && !noColor && isTabActive;

  const initialSizeRef = useRef(sizeKey);
  const introPlayedRef = useRef(!introEnabled);
  const prevThemeRef = useRef(theme.id);
  const prevPulseKeyRef = useRef(telemetryPulseKey);
  const playingIntroRef = useRef(false);

  const [activeFrames, setActiveFrames] = useState<BannerFrameState[] | null>(null);
  const [frameIdx, setFrameIdx] = useState(0);

  const finishPlayback = useCallback(
    (notifyIntro: boolean) => {
      playingIntroRef.current = false;
      setActiveFrames(null);
      setFrameIdx(0);
      if (notifyIntro && !introPlayedRef.current) {
        introPlayedRef.current = true;
        onIntroComplete?.();
      }
    },
    [onIntroComplete]
  );

  // Initial neon power-on intro sequence.
  useEffect(() => {
    if (!introEnabled || introPlayedRef.current) return;
    if (!animEligible) {
      finishPlayback(true);
      return;
    }
    playingIntroRef.current = true;
    setActiveFrames(buildBannerIntroFrames(tier));
    setFrameIdx(0);
  }, [introEnabled, animEligible, tier, finishPlayback]);

  // Replay compact ignition sweep + dual trace pulse when switching themes live via [t].
  useEffect(() => {
    if (prevThemeRef.current === theme.id) return;
    prevThemeRef.current = theme.id;
    if (!animEligible || !introPlayedRef.current) return;
    playingIntroRef.current = false;
    setActiveFrames(buildBannerPulseFrames(tier, true));
    setFrameIdx(0);
  }, [theme.id, animEligible, tier]);

  // Zip twin energy packets along circuit traces when live telemetry lands or refreshes.
  useEffect(() => {
    if (telemetryPulseKey === prevPulseKeyRef.current) return;
    prevPulseKeyRef.current = telemetryPulseKey;
    if (!animEligible || !introPlayedRef.current || activeFrames !== null) return;
    playingIntroRef.current = false;
    setActiveFrames(buildBannerPulseFrames(tier, false));
    setFrameIdx(0);
  }, [telemetryPulseKey, animEligible, tier, activeFrames]);

  // Step frames at 46ms (cleanly above Ink's 32ms throttle so ConPTY never flickers).
  useEffect(() => {
    if (!activeFrames) return;
    const total = activeFrames.length;
    const timer = setInterval(() => {
      setFrameIdx((prev) => {
        if (prev + 1 >= total) {
          clearInterval(timer);
          return total;
        }
        return prev + 1;
      });
    }, FRAME_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [activeFrames]);

  // Settle cleanly once final animation frame completes.
  useEffect(() => {
    if (!activeFrames || frameIdx < activeFrames.length) return;
    finishPlayback(playingIntroRef.current);
  }, [activeFrames, frameIdx, finishPlayback]);

  useEffect(() => {
    if (sizeKey !== initialSizeRef.current) {
      initialSizeRef.current = sizeKey;
      if (activeFrames) {
        finishPlayback(true);
      } else {
        introPlayedRef.current = true;
      }
    }
  }, [sizeKey, activeFrames, finishPlayback]);

  useEffect(() => {
    if ((!introEnabled && playingIntroRef.current) || (!isTabActive && activeFrames)) {
      finishPlayback(isTabActive);
    }
  }, [introEnabled, isTabActive, activeFrames, finishPlayback]);

  useInput(
    (input, key) => {
      if (key.ctrl && input === 'c') return;
      finishPlayback(true);
    },
    { isActive: activeFrames !== null }
  );

  const currentFrame = activeFrames
    ? (activeFrames[Math.min(frameIdx, activeFrames.length - 1)] ?? undefined)
    : undefined;

  const rows = useMemo(
    () =>
      buildBannerRows({
        theme,
        tier,
        truecolor,
        noColor,
        noGlow,
        frame: currentFrame,
        activityGlowFactor,
      }),
    [theme, tier, truecolor, noColor, noGlow, currentFrame, activityGlowFactor]
  );

  const boxWidth = tier === 'full' ? FULL_BANNER_WIDTH : STANDARD_BANNER_WIDTH;
  const minHeight = tier === 'full' && truecolor && !noColor ? FULL_BANNER_HEIGHT : undefined;

  return (
    <Box
      width={boxWidth}
      minHeight={minHeight}
      justifyContent="center"
      alignItems={tier === 'full' ? 'center' : 'flex-start'}
      flexShrink={0}
      flexDirection="column"
    >
      {rows.map((spans, rowIdx) => (
        <Text key={rowIdx}>
          {spans.map((span, spanIdx) => (
            <Text
              key={spanIdx}
              color={span.fg}
              backgroundColor={span.bg}
              bold={Boolean(span.bold)}
            >
              {span.text}
            </Text>
          ))}
        </Text>
      ))}
    </Box>
  );
};

export const AkshitBanner = React.memo(AkshitBannerInner);
