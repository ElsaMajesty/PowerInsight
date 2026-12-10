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
      <Banner tone="bad" title="后端未连接">
        {`${healthError.code || 'NETWORK'} · 当前 BASE_URL 见 src/config.js，确认手机与电脑在同一 Wi-Fi。`}
        <Text>{'  '}</Text>
        <TouchableOpacity onPress={refreshHealth}>
          <Text style={{ color: colors.primary, fontWeight: '700' }}>重试</Text>
        </TouchableOpacity>
      </Banner>
    );
  }

  if (health && health.snapshotReady === false) {
    return (
      <Banner tone="warn" title="后端在线，但数据快照未就绪">
        接口会返回 NO_DATA，等数据侧导出快照后下拉刷新即可。
      </Banner>
    );
  }

  return null;
}
