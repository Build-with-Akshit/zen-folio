import React, { useEffect, useRef, useState } from 'react';
import { Box, Text, useInput } from 'ink';
import type { Theme } from '../types.js';

export type RemoteSyncStatus = 'syncing' | 'synced' | 'bundled';

interface BootScreenProps {
  theme: Theme;
  remoteStatus: RemoteSyncStatus;
  onComplete: () => void;
}

const TOTAL_STEPS = 5;

export const BootScreen: React.FC<BootScreenProps> = ({
  theme,
  remoteStatus,
  onComplete,
}) => {
  const [step, setStep] = useState(0);
  const completedRef = useRef(false);

  const finish = () => {
    if (completedRef.current) return;
    completedRef.current = true;
    onComplete();
  };

  useInput((input, key) => {
    if (key.ctrl && input === 'c') return;
    finish();
  });

  useEffect(() => {
    if (step >= TOTAL_STEPS) {
      const doneTimer = setTimeout(finish, 260);
      return () => clearTimeout(doneTimer);
    }

    const timer = setTimeout(() => setStep((s) => s + 1), 200);
    return () => clearTimeout(timer);
  }, [step]);

  const remoteLine =
    remoteStatus === 'syncing'
      ? '[ .... ] Syncing portfolio.json from GitHub...'
      : remoteStatus === 'synced'
        ? '[  OK  ] Synced live portfolio.json manifest.'
        : '[  OK  ] Loaded bundled portfolio manifest.';

  const bootLogs = [
    '[  OK  ] Initializing ZEN-FOLIO subsystem...',
    '[  OK  ] Mounting /dev/akshit/profile (read-only)...',
    '[  OK  ] Loading modules: JavaScript, React 19, Node.js...',
    remoteLine,
    '[  OK  ] Starting ANSI alternate screen workspace...',
  ];

  const progress = Math.min(100, Math.round((step / TOTAL_STEPS) * 100));
  const filled = Math.round(progress / 5);
  const bar = '█'.repeat(filled) + '░'.repeat(20 - filled);

  return (
    <Box flexDirection="column" padding={2}>
      <Text color={theme.primary} bold>
        ZEN-FOLIO KERNEL // BOOTLOADER
      </Text>
      <Text color={theme.muted}>{'─'.repeat(48)}</Text>

      <Box flexDirection="column" marginY={1}>
        {bootLogs.slice(0, step).map((line, i) => (
          <Text
            key={i}
            color={i === 3 && remoteStatus === 'syncing' ? theme.accent : theme.success}
          >
            {line}
          </Text>
        ))}
      </Box>

      <Box marginTop={1}>
        <Text color={theme.accent}>
          Loading [{bar}] {progress}%
        </Text>
      </Box>

      <Box marginTop={1}>
        <Text color={theme.muted}>(Press any key to skip)</Text>
      </Box>
    </Box>
  );
};
