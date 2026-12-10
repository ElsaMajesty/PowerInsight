// 后端健康提示条：连不上 / 快照未就绪时在页面顶部说明情况
import React from 'react';
import { Text, TouchableOpacity } from 'react-native';
import { useApp } from '../context/AppContext';
import { Banner } from './ScreenState';
import { appConfig } from '../theme';

const { colors } = appConfig;

export default function HealthBanner() {
  const { health, healthError, refreshHealth } = useApp();

  if (healthError) {
    return (
      <Banner tone="bad" title="Backend not connected">
        {`${healthError.code || 'NETWORK'} · current BASE_URL is in src/config.js; keep phone and computer on the same Wi-Fi.`}
        <Text>{'  '}</Text>
        <TouchableOpacity onPress={refreshHealth}>
          <Text style={{ color: colors.primary, fontWeight: '700' }}>Retry</Text>
        </TouchableOpacity>
      </Banner>
    );
  }

  if (health && health.snapshotReady === false) {
    return (
      <Banner tone="warn" title="Backend online, snapshot not ready">
        the API returns NO_DATA until the snapshot is exported; pull to refresh afterwards.
      </Banner>
    );
  }

  return null;
}
