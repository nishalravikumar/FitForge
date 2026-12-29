import React, { useEffect, useRef } from 'react';
import { StatusBar } from 'expo-status-bar';
import { DarkTheme, DefaultTheme, NavigationContainer, type NavigationState } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Animated, View } from 'react-native';
import { usePop } from './src/components/motion';

import { AuthProvider, useAuth } from './src/context/AuthContext';
import { ThemeProvider } from './src/context/ThemeContext';
import { PrefsProvider } from './src/context/PrefsContext';
import { t } from './src/i18n';
import { colors, type ThemeMode } from './src/theme';
import type { RootStackParamList, TabParamList } from './src/navigation';
import { Loading } from './src/components/ui';
import { DialogHost } from './src/components/DialogHost';
import { useAvatarLook } from './src/components/avatarStore';
import { preloadBody } from './src/components/ttf/files';

import AuthScreen from './src/screens/AuthScreen';
import OnboardingScreen from './src/screens/OnboardingScreen';
import TodayScreen from './src/screens/TodayScreen';
import TrainScreen from './src/screens/TrainScreen';
import NutritionScreen from './src/screens/NutritionScreen';
import ProgressScreen from './src/screens/ProgressScreen';
import ProfileScreen from './src/screens/ProfileScreen';
import ProgramDetailScreen from './src/screens/ProgramDetailScreen';
import ExerciseDetailScreen from './src/screens/ExerciseDetailScreen';
import ActiveWorkoutScreen from './src/screens/ActiveWorkoutScreen';
import WorkoutCompleteScreen from './src/screens/WorkoutCompleteScreen';
import GuidedRoutineScreen from './src/screens/GuidedRoutineScreen';
import AvatarScreen from './src/screens/AvatarScreen';
import WorkoutDetailScreen from './src/screens/WorkoutDetailScreen';
import LockScreen from './src/screens/LockScreen';
import FoodSearchScreen from './src/screens/FoodSearchScreen';
import FoodSnapScreen from './src/screens/FoodSnapScreen';
import ActivityLogScreen from './src/screens/ActivityLogScreen';
import LicencesScreen from './src/screens/LicencesScreen';
import CustomWorkoutEditScreen from './src/screens/CustomWorkoutEditScreen';

const Stack = createNativeStackNavigator<RootStackParamList>();
const Tab = createBottomTabNavigator<TabParamList>();

const navTheme = (mode: ThemeMode) => {
  const base = mode === 'light' ? DefaultTheme : DarkTheme;
  return { ...base, colors: { ...base.colors, background: colors.bg, card: colors.bg, primary: colors.primary, text: colors.text, border: colors.border } };
};

const TAB_ICONS: Record<keyof TabParamList, [keyof typeof Ionicons.glyphMap, keyof typeof Ionicons.glyphMap]> = {
  Today: ['today', 'today-outline'],
  Train: ['barbell', 'barbell-outline'],
  Nutrition: ['restaurant', 'restaurant-outline'],
  Progress: ['stats-chart', 'stats-chart-outline'],
  Profile: ['person-circle', 'person-circle-outline'],
};

/** the tab icon gives a little bounce when its tab is picked */
function TabIcon({ name, focused, size, color }: { name: React.ComponentProps<typeof Ionicons>['name']; focused: boolean; size: number; color: string }) {
  const pop = usePop(focused);
  return (
    <Animated.View style={{ transform: [{ scale: pop }] }}>
      <Ionicons name={name} size={size} color={color} />
    </Animated.View>
  );
}

function Tabs() {
  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarLabel: t(route.name),
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.muted,
        tabBarStyle: { backgroundColor: colors.card, borderTopColor: colors.border, height: 62, paddingBottom: 8, paddingTop: 6 },
        tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
        tabBarIcon: ({ focused, color, size }) => <TabIcon name={TAB_ICONS[route.name][focused ? 0 : 1]} focused={focused} size={size} color={color} />,
        // switching tabs: the new screen fades and slides in a touch instead of cutting
        animation: 'shift',
      })}
    >
      <Tab.Screen name="Today" component={TodayScreen} />
      <Tab.Screen name="Train" component={TrainScreen} />
      <Tab.Screen name="Nutrition" component={NutritionScreen} />
      <Tab.Screen name="Progress" component={ProgressScreen} />
      <Tab.Screen name="Profile" component={ProfileScreen} />
    </Tab.Navigator>
  );
}

function Root() {
  const { loading, profile, locked } = useAuth();
  const look = useAvatarLook();
  const ready = !loading && !!profile?.onboarded && !locked;
  // read your avatar's body in the background a few seconds after start, so the first demo opens sooner
  useEffect(() => {
    if (!ready) return;
    const id = setTimeout(() => preloadBody(look.sex === 'FEMALE' ? 'female' : 'male'), 3000);
    return () => clearTimeout(id);
  }, [ready, look.sex]);
  if (loading) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        <Loading />
      </View>
    );
  }
  if (!profile) return <AuthScreen />;
  if (locked) return <LockScreen />;
  if (!profile.onboarded) return <OnboardingScreen />;

  return (
    <Stack.Navigator
      screenOptions={{
        headerStyle: { backgroundColor: colors.bg },
        headerTintColor: colors.text,
        headerTitleStyle: { fontWeight: '700' },
        contentStyle: { backgroundColor: colors.bg },
        headerShadowVisible: false,
        // pages slide in from the side (Android's own smooth transition, drawn natively)
        animation: 'slide_from_right',
      }}
    >
      <Stack.Screen name="Tabs" component={Tabs} options={{ headerShown: false }} />
      <Stack.Screen name="ProgramDetail" component={ProgramDetailScreen} options={{ title: '' }} />
      <Stack.Screen name="ExerciseDetail" component={ExerciseDetailScreen} options={{ title: '' }} />
      <Stack.Screen
        name="ActiveWorkout"
        component={ActiveWorkoutScreen}
        options={{ title: t('Workout'), gestureEnabled: false, headerBackVisible: false, animation: 'slide_from_bottom' }}
      />
      <Stack.Screen name="WorkoutComplete" component={WorkoutCompleteScreen} options={{ headerShown: false, gestureEnabled: false, animation: 'fade_from_bottom' }} />
      <Stack.Screen name="GuidedRoutine" component={GuidedRoutineScreen} options={{ title: t('Warm-up') }} />
      <Stack.Screen name="Avatar" component={AvatarScreen} options={{ title: t('Your avatar') }} />
      <Stack.Screen name="WorkoutDetail" component={WorkoutDetailScreen} options={{ title: t('Workout') }} />
      <Stack.Screen name="CustomWorkoutEdit" component={CustomWorkoutEditScreen} options={{ title: t('New workout') }} />
      <Stack.Screen name="FoodSearch" component={FoodSearchScreen} options={{ title: t('Add food'), presentation: 'modal', animation: 'slide_from_bottom' }} />
      <Stack.Screen name="FoodCapture" component={FoodSnapScreen} options={{ title: t('Snap meal'), presentation: 'modal', animation: 'slide_from_bottom' }} />
      <Stack.Screen name="ActivityLog" component={ActivityLogScreen} options={{ title: t('Log activity'), presentation: 'modal', animation: 'slide_from_bottom' }} />
      <Stack.Screen name="Licences" component={LicencesScreen} options={{ title: t('Open-source licences') }} />
    </Stack.Navigator>
  );
}

// developer tools: the web preview opened with ?thumbs=1 renders the 3D still pictures (ThumbMaker.tsx), and with
// ?anatomy=1 the muscle chart layers (AnatomyMaker.tsx)
const DEV_QUERY = __DEV__ && typeof window !== 'undefined' && typeof window.location?.search === 'string' ? window.location.search : '';
const THUMBS = DEV_QUERY.includes('thumbs=1');
const ANATOMY = DEV_QUERY.includes('anatomy=1');

export default function App() {
  if (THUMBS) {
    const ThumbMaker = require('./src/components/ttf/ThumbMaker').default;
    return <ThumbMaker />;
  }
  if (ANATOMY) {
    const AnatomyMaker = require('./src/components/ttf/AnatomyMaker').default;
    return <AnatomyMaker />;
  }
  return <AppMain />;
}

function AppMain() {
  // switching light/dark redraws the screens from scratch; this keeps you on the screen you were on
  const navState = useRef<NavigationState | undefined>(undefined);
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        {(mode) => (
          <PrefsProvider>
          {(prefsKey) => (
          <AuthProvider>
            <NavigationContainer key={`nav-${mode}-${prefsKey}`} theme={navTheme(mode)} documentTitle={{ formatter: (o) => (typeof o?.title === 'string' && o.title ? `${o.title} · FitForge` : 'FitForge') }} initialState={navState.current} onStateChange={(s) => { navState.current = s; }}>
              <StatusBar style={mode === 'light' ? 'dark' : 'light'} />
              <Root />
            </NavigationContainer>
            <DialogHost key={`dialog-${mode}-${prefsKey}`} />
          </AuthProvider>
          )}
          </PrefsProvider>
        )}
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
