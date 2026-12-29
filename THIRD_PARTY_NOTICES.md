# Third-party notices

FitForge's own code is under the MIT licence (`LICENSE`). These bundled files come from other projects and keep their
own licences. Their licence texts are included next to them, as their licences require.

## 3D exercise clips, bodies and equipment: `assets/ttf/`

- **Exercise clips, male and female bodies, rigs and the mistake catalogue** are adapted from
  [talktofit-3d-exercises](https://github.com/cihataykas/talktofit-3d-exercises) by Mustafa Cihat Aykaş, MIT licence:
  `assets/ttf/LICENSE-talktofit.txt`. FitForge converts the models to compact binary files, plays them on the GPU and
  renders the still pictures (`assets/ttf/thumbs`), avatar portraits (`assets/portraits`) and muscle chart layers
  (`assets/anatomy`, made with `src/components/ttf/AnatomyMaker.tsx`) from them. FitForge is not made by or affiliated with that project.
- **Gym equipment models** are adapted from [gym3d](https://github.com/devteamdrew/gym3d) by devteamdrew, MIT licence:
  `assets/ttf/LICENSE-gym3d.txt`.

## Food recognition model: `assets/models/food/food_v1.tflite`

Google's **AIY Vision food classifier V1** (`aiy/vision/classifier/food_V1`, about 2,000 dishes), Copyright Google
LLC, Apache License 2.0: `assets/models/food/LICENSE-food_v1-Apache-2.0.txt`. Used unchanged. Its dish names are in
`src/local/catalog/foodLabels.ts`.

## Optional Indian food model (not included)

FitForge can load a second model from `assets/models/food/indian_food.tflite` (80 Indian dishes, listed in
`src/local/catalog/indianLabels.ts`). The model used by the author was trained on the
[Khana dataset](https://khana.omkarprabhu.in/), which is licensed for **non-commercial research and education only**
and does not hold the copyright of its photos. For that reason it is not part of this repository or of the public APK.
If you add your own model, make sure its training data allows the use you intend.

## Data

- **Activity calorie estimates** use MET values rounded from the Compendium of Physical Activities (2024) and the
  standard ACSM formula (MET × 3.5 × body weight ÷ 200 per minute).
- **Nutrition values** are typical per-serving figures compiled for FitForge from public food composition data (such as
  USDA FoodData Central and the Indian Food Composition Tables). They are estimates, not lab measurements.

## Libraries

The app's npm dependencies (React Native, Expo, three.js and others, listed in `package.json`) are not stored in this
repository. They are installed by `npm install` and come with their own licences in `node_modules`.
