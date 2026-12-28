export interface CreatorPinMetric {
  id: string;
  postId: string;
  title: string;
  url: string;
  thumbnailUrl: string | null;
  nookLabel: string;
  clickCount: number;
  demandSignalCount: number;
  isMakerverse: boolean;
  createdAt: string;
}

export interface CreatorPinsDashboardData {
  pins: CreatorPinMetric[];
  totalPins: number;
  totalClicks: number;
  totalDemandSignals: number;
  isMockData: boolean;
}

export const MOCK_CREATOR_PINS_DASHBOARD: CreatorPinsDashboardData = {
  totalPins: 3,
  totalClicks: 42,
  totalDemandSignals: 11,
  isMockData: true,
  pins: [
    {
      id: 'mock-pin-1',
      postId: 'mock-post-1',
      title: 'Hand-Thrown Tea Mug',
      url: 'https://makerverse.com/items/tea-mug',
      thumbnailUrl: '/images/interiors/cottage.jpg',
      nookLabel: 'Cozy Corner',
      clickCount: 24,
      demandSignalCount: 7,
      isMakerverse: true,
      createdAt: '2026-12-01T12:00:00.000Z',
    },
    {
      id: 'mock-pin-2',
      postId: 'mock-post-2',
      title: 'Brass Camp Lantern',
      url: 'https://example.com/brass-lantern',
      thumbnailUrl: '/images/interiors/campsite.jpg',
      nookLabel: 'Campfire Hearth',
      clickCount: 11,
      demandSignalCount: 3,
      isMakerverse: false,
      createdAt: '2026-12-02T14:30:00.000Z',
    },
    {
      id: 'mock-pin-3',
      postId: 'mock-post-3',
      title: 'Botanical Reading Lamp',
      url: 'https://makerverse.com/items/reading-lamp',
      thumbnailUrl: '/images/interiors/castle.jpg',
      nookLabel: 'Ancient Library',
      clickCount: 7,
      demandSignalCount: 1,
      isMakerverse: true,
      createdAt: '2026-12-03T18:15:00.000Z',
    },
  ],
};
