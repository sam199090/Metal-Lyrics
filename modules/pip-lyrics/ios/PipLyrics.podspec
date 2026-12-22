Pod::Spec.new do |s|
  s.name           = 'PipLyrics'
  s.version        = '1.0.0'
  s.summary        = 'Native iOS PiP lyrics module for Metal-Lyrics'
  s.description    = 'Expo native module wrapping AVPictureInPictureController for synced lyrics.'
  s.license        = 'MIT'
  s.author         = 'Metal-Lyrics'
  s.homepage       = 'https://github.com/sam199090/Metal-Lyrics'
  s.platforms      = { :ios => '15.1' }
  s.swift_version  = '5.9'
  s.source         = { :path => '.' }
  s.source_files   = '**/*.{h,m,mm,swift}'

  s.dependency 'ExpoModulesCore'
end