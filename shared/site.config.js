export default {
  adminPath: '/admin/',

  defaults: {
    name: 'The Trust Researcher',
    url: 'https://samuelisola.netlify.app',
    language: 'en-NG',
    timezone: 'Africa/Lagos',
    currency: 'USD',
    brandColor: '#C5A048',
  },

  firebase: {
    apiKey: 'AIzaSyBvrrNvBWuChFcsLy05DABH_22OxDeNm1A',
    projectId: 'portfolio-eeb17',
  },

  cloudinary: {
    cloudName: 'gnfabunx',
    folder: 'portfolio',
    freeCredits: 25,
  },

  maker: {
    name: 'Samuel',
    business: 'The Trust Researcher',
    prefers: 'whatsapp',
    whatsapp: '2349115589440',
    phone: '2349115589440',
    email: 'isolasamuel.developer@gmail.com',
    carePrice: '15',
    careCovers: 'uploads & management',
  },

  help: [
    { title: 'Add a case study', url: '' },
    { title: 'Write a field note', url: '' },
    { title: 'Publish your changes', url: '' },
  ],

  demo: false,
};
