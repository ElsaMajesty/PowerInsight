// 液态玻璃输入框（受控组件，W5S2）
// value 来自父组件的 state，输入只通过 onChangeText 往上报。
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { appConfig, glass } from '../theme';

const { colors, type, space } = appConfig;

export default function GlassField({
  label,
  value,
  onChangeText,
  placeholder,
  secure = false,
  keyboardType = 'default',
  autoCapitalize = 'none',
  error = null,
  accessibilityLabel,
}) {
  const [focused, setFocused] = useState(false);
  const [reveal, setReveal] = useState(false);

  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>{label}</Text>

      <View
        style={[
          styles.field,
          {
            borderColor: error
              ? colors.bad
              : focused
              ? glass.stroke
              : glass.strokeSoft,
            backgroundColor: focused ? glass.surfaceRaised : glass.surface,
          },
        ]}
      >
        <TextInput
          style={styles.input}
          value={value}
          onChangeText={onChangeText}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          placeholder={placeholder}
          placeholderTextColor={colors.muted}
          secureTextEntry={secure && !reveal}
          keyboardType={keyboardType}
          autoCapitalize={autoCapitalize}
          autoCorrect={false}
          accessibilityLabel={accessibilityLabel || label}
          selectionColor={colors.primary}
        />

        {/* 密码可见切换：只有密码框才出现 */}
        {secure && (
          <Pressable
            onPress={() => setReveal((v) => !v)}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel={reveal ? 'Hide password' : 'Show password'}
            accessibilityState={{ selected: reveal }}
            style={styles.eye}
          >
            <Text style={styles.eyeTxt}>{reveal ? 'Hide' : 'Show'}</Text>
          </Pressable>
        )}
      </View>

      {!!error && <Text style={styles.err}>{error}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginBottom: space.md },
  label: {
    color: colors.muted,
    fontSize: type.label,
    marginBottom: space.xs,
    letterSpacing: 0.6,
  },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 50,
    borderRadius: glass.radiusSm,
    borderWidth: 1,
    paddingHorizontal: space.sm + 2,
  },
  input: {
    flex: 1,
    color: colors.text,
    fontSize: type.body,
    paddingVertical: 0,
  },
  eye: { paddingLeft: space.sm },
  eyeTxt: { color: colors.primary, fontSize: type.caption },
  err: { color: colors.bad, fontSize: type.caption, marginTop: space.xs },
});
