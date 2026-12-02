import process from 'node:process';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Box, Text, useInput, useStdout } from 'ink';
import {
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
  shimmerEnabled?: boolean;
  onShimmerComplete?: () => void;
  sizeKey?: string;
}

const AkshitBannerInner: React.FC<AkshitBannerProps> = ({
  theme,
  tier,
  noGlow = false,
  shimmerEnabled = false,
  onShimmerComplete,
  sizeKey = '',
}) => {
  const { stdout } = useStdout();
  const noColor = Boolean(process.env.NO_COLOR);
  const truecolor = supportsTruecolor(stdout);

  const initialSizeRef = useRef(sizeKey);
  const hasPlayedRef = useRef(false);
  const [shimmerCenter, setShimmerCenter] = useState<number | undefined>(undefined);

  const sweepEnd = (tier === 'full' ? FULL_BANNER_WIDTH : STANDARD_BANNER_WIDTH) + 6;
  const shimmerEligible = shimmerEnabled && truecolor && !noColor && !hasPlayedRef.current;

  const finishShimmer = useCallback(
    (notify: boolean) => {
      hasPlayedRef.current = true;
      setShimmerCenter(undefined);
      if (notify) {
        onShimmerComplete?.();
      }
    },
    [onShimmerComplete]
  );

  // Trigger shimmer only when sequenced phase turns active, or settle immediately if ineligible.
  useEffect(() => {
    if (!shimmerEnabled || hasPlayedRef.current) return;
    if (!truecolor || noColor) {
      finishShimmer(true);
      return;
    }
    setShimmerCenter(-6);
  }, [shimmerEnabled, truecolor, noColor, finishShimmer]);

  useEffect(() => {
    if (!shimmerEligible || shimmerCenter === undefined) return;
    // 45ms stays cleanly above Ink's 32ms render throttle so frames never pile up or blink.
    const timer = setInterval(() => {
      setShimmerCenter((prev) => {
        if (prev === undefined || prev >= sweepEnd) {
          clearInterval(timer);
          return undefined;
        }
        return prev + 3;
      });
    }, 45);
    return () => clearInterval(timer);
  }, [shimmerEligible, shimmerCenter !== undefined, sweepEnd]);

  // Notify parent once shimmer sweep naturally ends.
  const prevCenterRef = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (prevCenterRef.current !== undefined && shimmerCenter === undefined && !hasPlayedRef.current) {
      hasPlayedRef.current = true;
      onShimmerComplete?.();
    }
    prevCenterRef.current = shimmerCenter;
  }, [shimmerCenter, onShimmerComplete]);

  useEffect(() => {
    if (sizeKey !== initialSizeRef.current) {
      if (shimmerCenter !== undefined) {
        finishShimmer(true);
      } else {
        hasPlayedRef.current = true;
      }
    }
  }, [sizeKey, shimmerCenter, finishShimmer]);

  useEffect(() => {
    if (!shimmerEnabled && shimmerCenter !== undefined) {
      finishShimmer(false);
    }
  }, [shimmerEnabled, shimmerCenter, finishShimmer]);

  useInput(
    (input, key) => {
      if (key.ctrl && input === 'c') return;
      finishShimmer(true);
    },
    { isActive: shimmerCenter !== undefined }
  );

  const rows = useMemo(
    () =>
      buildBannerRows({
        theme,
        tier,
        truecolor,
        noColor,
        noGlow,
        shimmerCenter,
      }),
    [theme, tier, truecolor, noColor, noGlow, shimmerCenter]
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
