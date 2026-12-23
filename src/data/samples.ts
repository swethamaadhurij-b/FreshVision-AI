export const HERO_IMAGE = '/src/assets/images/hero_fresh_produce_1798016759043.jpg';

export interface SampleProduceItem {
  id: string;
  title: string;
  fileName: string;
  imageUrl: string;
  expectedHint: string;
}

export const SAMPLE_PRODUCE: SampleProduceItem[] = [
  {
    id: 'sample-fresh-apple',
    title: 'Red Gala Apple',
    fileName: 'sample_fresh_apple.jpg',
    imageUrl: '/src/assets/images/sample_fresh_apple_1798016759331.jpg',
    expectedHint: 'Clean skin sample',
  },
  {
    id: 'sample-rotten-apple',
    title: 'Moldy Apple',
    fileName: 'sample_rotten_apple.jpg',
    imageUrl: '/src/assets/images/sample_rotten_apple_1798016759398.jpg',
    expectedHint: 'Visible decay sample',
  },
  {
    id: 'sample-fresh-banana',
    title: 'Ripe Banana',
    fileName: 'sample_fresh_banana.jpg',
    imageUrl: '/src/assets/images/sample_fresh_banana_1798016758643.jpg',
    expectedHint: 'Unblemished sample',
  },
  {
    id: 'sample-rotten-banana',
    title: 'Spoiled Banana',
    fileName: 'sample_rotten_banana.jpg',
    imageUrl: '/src/assets/images/sample_rotten_banana_1798016759185.jpg',
    expectedHint: 'Dark mottled sample',
  },
  {
    id: 'sample-rotten-tomato',
    title: 'Bruised Tomato',
    fileName: 'sample_rotten_tomato.jpg',
    imageUrl: '/src/assets/images/sample_rotten_tomato_1798016757711.jpg',
    expectedHint: 'Mold & bruise sample',
  },
];
