import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Box, Text, useInput, useStdout } from 'ink';
import type { Theme } from '../types.js';

import type { RemoteDataSource } from '../types.js';

export type RemoteSyncStatus = 'syncing' | RemoteDataSource | 'bundled';

interface BootScreenProps {
  theme: Theme;
  remoteStatus: RemoteSyncStatus;
  remoteUpdatedAt?: string;
  onComplete: () => void;
}

type LogEntry =
  | { kind: 'hook'; text: string }
  | { kind: 'pending'; action: string; subject: string }
  | { kind: 'ok'; action: string; subject: string; sync?: boolean };

const STEP_INTERVAL_MS = 65;
const FINISH_SETTLE_MS = 160;

export const BootScreen: React.FC<BootScreenProps> = ({
  theme,
  remoteStatus,
  remoteUpdatedAt,
  onComplete,
}) => {
  const { stdout } = useStdout();
  const rows = stdout.rows || 24;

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

  const stream = useMemo<LogEntry[]>(() => {
    const isRemote = remoteStatus === 'raw' || remoteStatus === 'mirror';
    const netAction = isRemote ? 'Synced' : 'Loaded';
    const dateNote =
      remoteUpdatedAt && !Number.isNaN(new Date(remoteUpdatedAt).getTime())
        ? `, ${new Date(remoteUpdatedAt).toISOString().slice(0, 10)}`
        : '';
    const netSubject = isRemote
      ? `Network Portfolio Manifest (source: ${remoteStatus}${dateNote}).`
      : 'Local Bundled Profile Fallback (Offline Mode).';

    return [
      { kind: 'hook', text: ':: running early hook [zen-folio-tty]' },
      { kind: 'hook', text: ':: running hook [akshit-profile]' },
      { kind: 'pending', action: 'Mounting', subject: 'Temporary Portfolio Workspace /mnt/zen-folio...' },
      { kind: 'pending', action: 'Starting', subject: 'Initialize Zen-Folio Terminal Subsystem...' },
      { kind: 'pending', action: 'Starting', subject: 'Load Kernel Modules (JavaScript, React 19, Node)...' },
      { kind: 'ok', action: 'Mounted', subject: 'Temporary Portfolio Workspace /mnt/zen-folio.' },
      { kind: 'ok', action: 'Started', subject: 'Initialize Zen-Folio Terminal Subsystem.' },
      { kind: 'pending', action: 'Starting', subject: 'Rebuilding Certificate Store (10 verified records)...' },
      { kind: 'ok', action: 'Finished', subject: 'Load Kernel Modules (JavaScript, React 19, Node).' },
      { kind: 'pending', action: 'Starting', subject: 'Index Shipped Projects (DropThing, APIs, IP Counter)...' },
      { kind: 'ok', action: 'Finished', subject: 'Rebuilding Certificate Store (10 verified records).' },
      { kind: 'ok', action: 'Finished', subject: 'Index Shipped Projects (DropThing, APIs, IP Counter).' },
      { kind: 'pending', action: 'Starting', subject: 'Network Configuration (portfolio.json)...' },
      { kind: 'ok', action: netAction, subject: netSubject, sync: remoteStatus === 'syncing' },
      { kind: 'ok', action: 'Started', subject: 'Interactive TUI Shell (tty1).' },
      { kind: 'ok', action: 'Reached target', subject: 'Multi-User Zen-Folio Target.' },
    ];
  }, [remoteStatus]);

  useEffect(() => {
    if (step >= stream.length) {
      const doneTimer = setTimeout(finish, FINISH_SETTLE_MS);
      return () => clearTimeout(doneTimer);
    }

    const timer = setTimeout(() => setStep((s) => s + 1), STEP_INTERVAL_MS);
    return () => clearTimeout(timer);
  }, [step, stream.length]);

  // Keep only recent lines inside terminal height so fast boot scrolls cleanly like Linux TTY.
  const maxVisibleLines = Math.max(6, rows - 3);
  const visibleEntries = stream.slice(0, step).slice(-maxVisibleLines);

  return (
    <Box flexDirection="column" height={rows - 1} justifyContent="space-between" paddingX={1}>
      <Box flexDirection="column">
        {visibleEntries.map((entry, idx) => {
          if (entry.kind === 'hook') {
            return (
              <Text key={idx} color={theme.text} wrap="truncate-end">
                {entry.text}
              </Text>
            );
          }

          if (entry.kind === 'pending') {
            return (
              <Text key={idx} wrap="truncate-end">
                <Text color={theme.muted}>         {entry.action} </Text>
                <Text color={theme.text} bold>
                  {entry.subject}
                </Text>
              </Text>
            );
          }

          return (
            <Text key={idx} wrap="truncate-end">
              <Text color={theme.muted}>[  </Text>
              <Text color={entry.sync ? theme.accent : theme.success} bold>
                {entry.sync ? 'WAIT' : ' OK '}
              </Text>
              <Text color={theme.muted}>  ] </Text>
              <Text color={theme.text}>{entry.action} </Text>
              <Text color={theme.text} bold>
                {entry.subject}
              </Text>
            </Text>
          );
        })}
      </Box>

      <Text color={theme.muted}>Press any key to skip...</Text>
    </Box>
  );
};
