require 'json'

package = JSON.parse(File.read(File.join(__dir__, '..', 'package.json')))

Pod::Spec.new do |s|
  s.name           = 'PipLyrics'
  s.version        = package['version']
  s.summary        = 'Local Expo module for Picture-in-Picture lyrics overlay'
  s.description    = 'Renders synced lyrics into AVPictureInPictureController'
  s.license        = 'MIT'
  s.author         = 'Metal-Lyrics'
  s.homepage       = 'https://github.com/sam199090/Metal-Lyrics'
  s.platforms      = { :ios => '15.0' }
  s.swift_version  = '5.9'
  s.source         = { :git => 'https://github.com/sam199090/Metal-Lyrics.git' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  s.source_files = "**/*.{h,m,mm,swift,hpp,cpp}"
end