import React, { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import Svg, { Line, Polyline } from 'react-native-svg';
import { appConfig } from '../theme';

const { colors } = appConfig;

// 轻量曲线组件（不引第三方图表库，答辩时好解释）
// data: [{ x: 1..n, y: number }]
export default function LineChart({ data, height = 140, color = colors.primary }) {
  const [width, setWidth] = useState(0);

  const ys = data.map((d) => d.y);
  const max = Math.max(...ys, 1);
  const min = Math.min(...ys, 0);
  const range = max - min || 1;

  const points = data
    .map((d, i) => {
      const px = data.length <= 1 ? 0 : (i / (data.length - 1)) * width;
      const py = height - ((d.y - min) / range) * (height - 12) - 6;
      return `${px},${py}`;
    })
    .join(' ');

  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {width > 0 && (
        <Svg width={width} height={height}>
          <Line x1={0} y1={height - 6} x2={width} y2={height - 6} stroke={colors.border} strokeWidth={1} />
          <Polyline points={points} fill="none" stroke={color} strokeWidth={2} />
        </Svg>
      )}
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Text style={{ color: colors.muted, fontSize: 11 }}>{min.toFixed(0)}</Text>
        <Text style={{ color: colors.muted, fontSize: 11 }}>{max.toFixed(0)}</Text>
      </View>
    </View>
  );
}
