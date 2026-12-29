/**
 * The English strings the app translates (each language file maps these to its own words). Kept as a list so a
 * check can confirm every language covers the same strings. Text not listed here simply stays in English.
 */
export const KEYS = [
  // navigation and common words
  'Today', 'Train', 'Nutrition', 'Progress', 'Profile', 'Workout', 'Warm-up', 'Your avatar', 'New workout', 'Add food', 'Snap meal',
  'OK', 'Cancel', 'Save', 'Delete', 'Done', 'Back', 'Start', 'Skip', 'Discard', 'Error', 'Could not save', 'Try again', 'Open', 'View',
  'Log', 'Restore', 'Import', 'Optional', 'Edit ›', 'Swap', 'Log set', 'Sets', 'Rest', 'Seconds', 'SET', 'REPS', 'All',
  'Mine', 'Programs', 'Warm-ups', 'Exercises', 'Backup', 'PIN', 'Delete workout?', 'This cannot be undone.', 'Save changes',
  'Check your details', 'Get started', 'Your name', 'What should we call you?', 'Restore from a backup', 'Start over', 'Now',
  // settings
  'Settings', 'Appearance', 'Units', 'Language', 'Dark', 'Light', 'Exercise and food names stay in English.',
  // profile
  'Goal', 'Weight', 'Height', 'Age', 'Sex', 'Male', 'Female', 'Body', 'Workouts / week', 'Step goal', 'Edit profile & goals',
  'Training program', 'Stop program', 'Browse programs', 'About your numbers',
  'Training experience', 'Workouts per week', 'Daily step goal', 'Daily activity (outside workouts)', 'Beginner', 'Intermediate', 'Advanced',
  'Height (cm)', 'Height (ft)', 'Height (in)', 'Weight ({unit})', 'Goal weight ({unit})',
  'Lose fat', 'Build muscle', 'Get stronger', 'Stay fit & healthy',
  'Calorie deficit, high protein, strength + cardio', 'Hypertrophy training with a small surplus', 'Heavy compound lifts, progressive overload',
  'Balanced training and maintenance calories',
  'Mostly sitting', 'Lightly active', 'Moderately active', 'Very active', 'Athlete',
  'Desk job, little walking', 'Some walking, on your feet sometimes', 'On your feet a lot or 8–10k steps', 'Physical job or 12k+ steps',
  'Hard training + active job',
  'Select your sex (used for calorie calculation).', 'Enter an age between 13 and 100.', 'Enter height in cm (100–250).',
  'Enter height in feet and inches (3′ 4″ – 8′ 2″).', 'Enter weight in kg (30–300).', 'Enter weight in lb (66–660).',
  // today
  'Workout in progress', 'Resume workout', 'Start workout', "What you're missing today", 'This week', 'Streak', 'Steps today',
  'Nutrition today', 'Muscle recovery', 'Could not save steps', 'Protein', 'Carbs',
  'Fat', 'Fibre', 'Calories', 'Steps', 'kcal left', 'Rest day. Recover, move a little, come back stronger.',
  // train
  'Create a workout', 'No custom workouts yet', 'YOUR ACTIVE PROGRAM', 'All levels',
  'No programs match', 'Try another goal or level.', 'Start an empty workout', 'Search exercises', 'Any equipment', 'No exercises found',
  'No equipment',
  // workout
  'Preview', 'Empty workout', 'Add exercises to start logging.', 'Use original', 'Full instructions →', 'Add exercise',
  'Discard workout', 'Leave this workout?', 'No sets completed', 'Tick off or log at least one set to save this workout.',
  'Could not update the workout', 'Finish workout?', 'Keep previous', 'Update workout', 'Back to workout', 'Cool-down stretches · ~5 min',
  // nutrition and food
  'Last 7 days', 'Target', 'Activity bonus', 'Eaten', 'Left', 'Breakfast', 'Lunch', 'Snacks', 'Dinner', 'Snack',
  '📷 Snap meal', 'Add to diary', 'Back to list', 'Food name', 'Portion (optional)', 'Protein (g)', 'Carbs (g)', 'Fat (g)', 'Fibre (g)',
  'Food list', 'Manual entry',
  'Fit one dish inside the square', 'Scanning…', 'Pick the food myself', 'Approximate, for a standard portion: adjust if your plate is bigger or smaller.',
  'OR IS IT…', 'Allow camera', 'LOOKS LIKE', 'BEST GUESS (NOT SURE)', 'YOU PICKED', 'What did you eat?', "Couldn't match this to a food",
  'Food scanning works in the phone app.', 'Starting the camera…', 'Save to {meal}', 'Smaller portion', 'Bigger portion',
  // progress
  'workouts', 'this week', 'day streak', 'Body weight', 'Log your weight a few times a week to see your trend.', 'Steps · last 7 days',
  'History', 'No workouts yet', 'Muscle balance · last 30 days', 'Weekly volume ({unit})', '{w} since start', 'goal {w}',
  "Today's weight ({unit})", 'Enter a weight between {range}',
  // workout summary and exercise details
  'Muscles trained', 'minutes', 'sets', 'kcal', '{unit} lifted', '{unit} volume', 'Start cool-down', 'View avatar', '🎉 New personal records',
  'Muscles worked', 'Primary:', 'Secondary:', 'How to do it', 'Coaching tips', 'Your history', 'Compound', 'best weight', 'est. 1RM', 'most reps',
  // privacy and lock
  'Privacy & data', 'App lock (PIN)', 'Unlock with fingerprint / face', 'Save PIN', 'Lock now', 'Remove PIN', 'Export backup', 'Import backup',
  'Erase all data on this phone', 'New PIN (4–8 digits)', 'Repeat PIN', 'Erase everything?', 'Remove app lock?', 'Replace all data?',
  'Export backup?', 'Backup restored', 'Use 4 to 8 digits.', 'App lock on', 'Enter your PIN to unlock',
  // other screens
  'Swap exercise', 'Instead of', 'Best match', 'Same movement', 'No alternatives', 'days / week', 'weeks', 'Up next:', 'Next move',
  'Previous move', 'Workout name', 'Notes (optional)', 'No exercises yet', 'Delete workout', 'Check your workout', '3D character',
  'Muscle development', 'Evolution', 'FRONT', 'BACK',
  // layout labels
  'Show less', 'Show all', "Today's plan", 'Meals', 'Training', 'Day summary', 'Log meals to see your week here.', 'Finish a workout to fill this chart.', 'No steps counted this week yet.',
  'Layout', 'Comfortable', 'Compact', 'Home screen', 'Full', 'Focused', 'Focused hides quests and the recovery map on Today.',
  // Train layouts
  "Back to Train", "My workouts", "Warm-ups & cool-downs", "Exercise library", "Overview layout", "Tabs layout", "See all", "NEXT IN YOUR PROGRAM", "SUGGESTED FOR TODAY", "{n}% ready", "{n} exercises · {s} sets", "Program", "Quick start", "Build a workout", "Build your own workout", "Pick exercises, sets and rest. Saved on this phone.", "{n} exercises · ~{m} min", "~{n} min", "Cool-down", "All {n}", "{n} moves", "{n}×/week", "{n} weeks", "Cool-downs & stretches", "no equipment", "{n} exercises · {s} sets · ~{m} min", "Edit", "+{n} more", "Your active program", "{n} programs", "Clear search", "Filters", "{n} of {total} exercises", "Clear filters", "Train screen", "Overview", "Tabs", "Overview shows everything on one page. Tabs splits it into four lists.",
  // Progress redesign
  "Workout calendar", "Previous month", "Next month", "active days", "time trained", "{n} workouts", "{m} min · {s} sets", "{n} of {target} workouts", "current", "change", "days logged", "{w} per week", "Weigh-ins", "7-day average", "Upper body", "Core", "Lower body", "Well balanced", "Fairly balanced", "Uneven", "Very uneven", "{n} sets in the last 30 days", "Trained least", "Trained most", "Where your sets went", "{n} sets", "Most trained", "Needs work", "All muscles", "Your smart suggestions will prioritise the muscles that need work.",
  "Not enough data yet",
  // Workout screen
  "Time", "Set", "min", "Not started", "SECONDS",
  "Use", "Use this exercise", "That looks too high for one food. Check the numbers (up to 5000 kcal and 500 g).", "Enter a name and the calories (or protein, carbs and fat).", "Those numbers look too high for one food", "The sets you ticked for it will be cleared.",
  "More display options", "Fewer display options", "Tap Steps to enter them", "{km} km walked",
  "Good form",
  "Choose the male or female body that demonstrates every exercise.", "This body demonstrates every exercise.",
  "Starting", "Growing", "Developed",
  "The 3D demo couldn't load.",
  "Discard changes?", "Your changes to this workout are not saved yet.", "Keep editing",
  "Water", "{n} of {goal} L", "Water goal reached. Nice.", "{n} glasses · {left} ml to go", "Remove a glass", "Glass {ml} ml", "Bottle {ml} ml", "Log activity", "Minutes must be between 1 and 600", "Delete {name}?", "Choose another activity", "How long?", "{n} min", "Minutes", "≈ {n} kcal burned", "+{n} kcal added to your food budget", "Logged today", "Logged that day", "Nothing logged yet. Pick an activity above.", "{m} min · {k} kcal", "Total {k} kcal · +{b} kcal to your food budget", "Calories are estimates from each activity's MET value and your body weight. Half of them are added to your food budget.", "Other activities", "Walks, sports, yoga, dancing... Tap + to log one.",
  "Nothing logged", "Under budget", "On target", "Over budget", "{n} days logged · {k} on target", "Water goal reached", "{n} of {b} kcal", "Protein {p} g · Carbs {c} g · Fat {f} g", "Water {n} L", "Open in diary", "{n} days", "Log meals to see your trends here.", "Dashed line = average daily budget", "avg kcal / day", "on target", "Average on the days you logged", "Water goal reached on {k} of {n} days", "Food diary", "Food calendar", "Calories & macros",
  "Walking & running", "Cycling & swimming", "Sports", "Yoga, dance & classes", "Everyday activity", "Walking, easy pace", "Brisk walking", "Hiking / trekking", "Climbing stairs", "Jogging (about 8 km/h)", "Running (about 10 km/h)", "Running fast (about 12 km/h)", "Cycling, easy", "Cycling, moderate", "Swimming, easy", "Swimming laps", "Cricket", "Football", "Badminton", "Tennis", "Table tennis", "Basketball", "Volleyball", "Kabaddi", "Yoga", "Power yoga", "Pilates", "Dancing", "Zumba / aerobics", "Skipping rope", "Martial arts", "Stretching", "Housework (cleaning, mopping)", "Gardening", "Playing with children",
  "Open-source licences", "Made with", "Libraries", "Android libraries", "FitForge is open source under the MIT licence. It is built with other people's work, and their licences ask for these notices to be included with the app. Tap a name to read its licence.", "Google's Android libraries and Kotlin coroutines, under the Apache License 2.0.",
] as const;
