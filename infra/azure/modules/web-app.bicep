@description('Azure region where the web app and staging slot are deployed.')
param location string

@description('Resource ID of the Linux App Service plan hosting the web app and staging slot.')
param appServicePlanId string

@description('Globally unique name of the Azure Web App.')
param webAppName string

@description('Name of the pre-production deployment slot.')
param stagingSlotName string = 'staging'

@description('Linux runtime stack for the static Node server.')
param linuxFxVersion string = 'NODE|24-lts'

@description('Startup command executed on the Linux App Service host.')
param appCommandLine string = 'node server.mjs'

@description('Keep the Linux worker warm between requests.')
param alwaysOn bool = true

@description('Resource tags applied to all resources in this module.')
param tags object = {}

var commonAppSettings = [
  {
    name: 'SCM_DO_BUILD_DURING_DEPLOYMENT'
    value: 'false'
  }
  {
    name: 'ENABLE_ORYX_BUILD'
    value: 'false'
  }
  {
    name: 'NODE_ENV'
    value: 'production'
  }
  {
    name: 'WEBSITE_SWAP_WARMUP_PING_STATUSES'
    value: '200'
  }
]

var commonSiteConfig = {
  linuxFxVersion: linuxFxVersion
  appCommandLine: appCommandLine
  alwaysOn: alwaysOn
  http20Enabled: true
  minTlsVersion: '1.2'
  scmMinTlsVersion: '1.2'
  ftpsState: 'Disabled'
  use32BitWorkerProcess: false
  appSettings: commonAppSettings
}

resource webApp 'Microsoft.Web/sites@2024-11-01' = {
  name: webAppName
  location: location
  kind: 'app,linux'
  tags: tags
  properties: {
    serverFarmId: appServicePlanId
    httpsOnly: true
    clientAffinityEnabled: false
    publicNetworkAccess: 'Enabled'
    siteConfig: commonSiteConfig
  }
}

resource webAppScmBasicAuth 'Microsoft.Web/sites/basicPublishingCredentialsPolicies@2024-11-01' = {
  parent: webApp
  name: 'scm'
  properties: {
    allow: false
  }
}

resource webAppFtpBasicAuth 'Microsoft.Web/sites/basicPublishingCredentialsPolicies@2024-11-01' = {
  parent: webApp
  name: 'ftp'
  properties: {
    allow: false
  }
}

resource stagingSlot 'Microsoft.Web/sites/slots@2024-11-01' = {
  parent: webApp
  name: stagingSlotName
  location: location
  kind: 'app,linux'
  tags: union(tags, {
    slot: stagingSlotName
  })
  properties: {
    serverFarmId: appServicePlanId
    httpsOnly: true
    clientAffinityEnabled: false
    publicNetworkAccess: 'Enabled'
    siteConfig: commonSiteConfig
  }
}

resource stagingSlotScmBasicAuth 'Microsoft.Web/sites/slots/basicPublishingCredentialsPolicies@2024-11-01' = {
  parent: stagingSlot
  name: 'scm'
  properties: {
    allow: false
  }
}

resource stagingSlotFtpBasicAuth 'Microsoft.Web/sites/slots/basicPublishingCredentialsPolicies@2024-11-01' = {
  parent: stagingSlot
  name: 'ftp'
  properties: {
    allow: false
  }
}

output productionDefaultHostName string = webApp.properties.defaultHostName
output stagingDefaultHostName string = stagingSlot.properties.defaultHostName
