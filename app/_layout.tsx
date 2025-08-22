import React, { useEffect } from 'react';
import { Slot } from 'expo-router';
import { Provider } from 'react-redux';
import { PaperProvider } from 'react-native-paper';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { store } from '../src/store';
import { ThemeProvider } from '../src/context/ThemeContext';
import { authService } from '../src/services/authService';

export default function RootLayout() {
  useEffect(() => {
    // Initialize auth service
    authService.refreshUserData();
  }, []);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <Provider store={store}>
          <ThemeProvider>
            <PaperProvider>
              <Slot />
            </PaperProvider>
          </ThemeProvider>
        </Provider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}