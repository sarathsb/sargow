/// Sample data for the screens added from the design. Used only when
/// `AppSession.isDemo` is true, never as a fallback for a failed API call.
class LearningDemoData {
  static const competitiveExams = <Map<String, dynamic>>[
    {
      'slug': 'demo-kpsc-ldc',
      'name': {'en': 'Kerala PSC LDC', 'ml': 'കേരള പി.എസ്.സി എൽ.ഡി.സി'},
    },
    {
      'slug': 'demo-ssc-cgl',
      'name': {'en': 'SSC CGL', 'ml': 'എസ്.എസ്.സി സി.ജി.എൽ'},
    },
  ];

  static const track = <String, dynamic>{
    'slug': 'demo-class-10',
    'name': {'en': 'Class 10', 'ml': 'ക്ലാസ് 10'},
    'subjects': [
      {
        'id': 'demo-physics',
        'name': {'en': 'Physics', 'ml': 'ഭൗതികശാസ്ത്രം'},
        'topics': [
          {
            'id': 'demo-ch-1',
            'name': {'en': 'Effects of electric current'},
          },
          {
            'id': 'demo-ch-2',
            'name': {'en': 'Magnetic effect of current'},
          },
          {
            'id': 'demo-ch-3',
            'name': {'en': 'Electromagnetic induction'},
          },
        ],
      },
      {
        'id': 'demo-chemistry',
        'name': {'en': 'Chemistry', 'ml': 'രസതന്ത്രം'},
        'topics': [
          {
            'id': 'demo-ch-4',
            'name': {'en': 'Periodic table'},
          },
        ],
      },
      {
        'id': 'demo-maths',
        'name': {'en': 'Mathematics', 'ml': 'ഗണിതം'},
        'topics': [
          {
            'id': 'demo-ch-5',
            'name': {'en': 'Arithmetic sequences'},
          },
        ],
      },
    ],
  };

  static const materials = <Map<String, dynamic>>[
    {
      'id': 'demo-note',
      'title': {'en': 'Chapter summary notes'},
      'materialType': 'PDF',
      'isPremium': false,
    },
    {
      'id': 'demo-formula',
      'title': {'en': 'Formula sheet'},
      'materialType': 'FORMULA',
      'isPremium': true,
    },
  ];

  static const pyqs = <Map<String, String>>[
    {
      'marks': '4 marks',
      'text': 'Draw the diagram of an AC generator and explain its working.',
    },
    {
      'marks': '2 marks',
      'text': 'State Faraday’s law of electromagnetic induction.',
    },
    {
      'marks': '3 marks',
      'text': 'Distinguish between a step-up and a step-down transformer.',
    },
  ];

  static const teachers = <Map<String, dynamic>>[
    {
      'initials': 'AN',
      'name': 'Anitha (sample)',
      'qualification': 'M.Sc Physics · B.Ed · 8 yrs',
      'rating': '4.8',
      'reviews': 214,
      'languages': 'മലയാളം, English',
    },
    {
      'initials': 'RK',
      'name': 'Rajesh (sample)',
      'qualification': 'M.Sc Physics · 12 yrs',
      'rating': '4.9',
      'reviews': 98,
      'languages': 'English',
    },
  ];

  static const news = <Map<String, String>>[
    {'tag': 'EDUCATION', 'title': 'Sample education headline'},
    {'tag': 'KERALA', 'title': 'Sample district news headline'},
    {'tag': 'INDIA', 'title': 'Sample national news headline'},
    {'tag': 'WORLD', 'title': 'Sample world news headline'},
  ];

  static const currentAffairs = <Map<String, String>>[
    {'category': 'Economy', 'title': 'Sample current affairs item'},
    {'category': 'Science', 'title': 'Sample current affairs item'},
  ];

  static const gkCategories = ['Kerala', 'India', 'World', 'Science'];
}
