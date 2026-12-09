Pod::Spec.new do |s|
  s.name           = 'FieldMotion'
  s.version        = '0.1.0'
  s.summary        = 'CoreMotion attitude and magnetometer events for Magnetic Vision'
  s.description    = 'Streams true-north-referenced device attitude, gravity and calibrated magnetic field.'
  s.author         = ''
  s.homepage       = 'https://docs.expo.dev/modules/'
  s.platforms      = { :ios => '16.4' }
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.frameworks = 'CoreMotion'

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
  }

  s.source_files = "**/*.{h,m,mm,swift,hpp,cpp}"
end
