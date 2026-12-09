import { CommonActions, useNavigation } from '@react-navigation/native';
import React, { useRef, useState } from 'react';
import { StyleSheet } from 'react-native';
import { NameField } from '../../components/NameField';
import { Text } from '../../components/Text';
import { finishOnboarding } from '../../data/preferences';
import { OnboardingFrame, RiseIn } from './OnboardingFrame';

/** Onboarding 3 of 3: an optional first name, then Home. */
export function OnboardingNameScreen() {
  const navigation = useNavigation();
  const [name, setName] = useState('');
  const finishing = useRef(false);

  // Always enabled: a blank name is fine, and Home then greets without one.
  const letsCook = async () => {
    if (finishing.current) return;
    finishing.current = true;
    try {
      await finishOnboarding(name);
    } catch (e) {
      // Never strand the user here over a failed write; the name can be added
      // in Profile.
      console.error('[onboarding] could not save', e instanceof Error ? e.name : typeof e);
    }
    // Leave the onboarding stack for Main (Home, first-run state with an
    // empty library). The reset goes to the root navigator, Onboarding's parent.
    const reset = CommonActions.reset({ index: 0, routes: [{ name: 'Main' }] });
    const root = navigation.getParent();
    if (root) root.dispatch(reset);
    else navigation.dispatch(reset);
  };

  return (
    <OnboardingFrame step={3} action="Let's cook" onAction={letsCook} keyboardAware>
      <RiseIn style={styles.headline}>
        <Text role="prepHeadline" accessibilityRole="header">
          What should we call you?
        </Text>
      </RiseIn>
      <NameField
        value={name}
        onChangeText={setName}
        topSpacing={32}
        helper="Optional. It's just for the greeting on Home, and you can change it in Profile."
        returnKeyType="go"
        onSubmitEditing={letsCook}
      />
    </OnboardingFrame>
  );
}

const styles = StyleSheet.create({
  headline: {
    marginTop: 28,
  },
});
