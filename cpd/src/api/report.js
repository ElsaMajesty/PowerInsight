import * as FileSystem from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { dataGet } from './dataClient';
import { Platform, Share } from 'react-native';

export async function exportDailyReport(date) {
  const report = await dataGet('/api/report/daily', { date });
  if (!report.hasData) throw new Error('No report data for the selected date.');
  const value = (item) => item == null ? '—' : String(item).replace(/[\r\n]/g, ' ');
  const content = [
    '# PowerInsight · Daily report · ' + date,
    '',
    '## Spot market',
    '- Day-ahead: ' + value(report.spot?.da_price) + ' CNY/MWh',
    '- Real-time: ' + value(report.spot?.rt_price) + ' CNY/MWh',
    '',
    '## Supply and system load',
    '- Peak load: ' + value(report.supply?.load_peak) + ' MW',
    '- Blocked sections: ' + value(report.congestion?.blocked_sections),
    '- Forecast demand: ' + value(report.load?.pred_mwh) + ' MWh',
    '- Actual demand: ' + value(report.load?.act_mwh) + ' MWh',
    '',
    '## Grid nodes',
    '- Highest daily average: ' + value(report.nodeHigh?.node) + ' · ' + value(report.nodeHigh?.avg_price),
    '- Lowest daily average: ' + value(report.nodeLow?.node) + ' · ' + value(report.nodeLow?.avg_price),
  ].join('\n');
  if (Platform.OS !== 'web') {
    if (await Sharing.isAvailableAsync()) {
      const file = FileSystem.cacheDirectory + 'PowerInsight-' + date + '.md';
      await FileSystem.writeAsStringAsync(file, content, { encoding: FileSystem.EncodingType.UTF8 });
      await Sharing.shareAsync(file, { mimeType: 'text/markdown', UTI: 'net.daringfireball.markdown' });
      return;
    }
    await Share.share({ title: 'PowerInsight daily report · ' + date, message: content });
    return;
  }
  const url = URL.createObjectURL(new Blob([content], { type: 'text/markdown;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'PowerInsight-' + date + '.md';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
