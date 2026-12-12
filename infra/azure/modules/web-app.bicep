@description('Azure region where the App Service plan, web app, and staging slot are deployed.')
param location string

@description('Logical regional target identifier (for example, eastasia).')
param target string

@description('Name of the Linux App Service plan.')
param appServicePlanName string

@description('Globally unique name of the Azure Web App.')
param webAppName string

@description('Name of the pre-production deployment slot.')
param stagingSlotName string = 'staging'

@description('App Service plan SKU name. Standard S1 or higher is required for deployment slots.')
@allowed([
  'S1'
  'S2'
  'S3'
  'P0v3'
  'P1v3'
  'P2v3'
  'P3v3'
])
param skuName string = 'S1'

@description('App Service plan SKU tier matching skuName.')
@allowed([
  'Standard'
  'PremiumV3'
])
param skuTier string = 'Standard'

@description('Number of worker instances for the App Service plan.')
@minValue(1)
param skuCapacity int = 1

@description('Linux runtime stack for the static Node server.')
param linuxFxVersion string = 'NODE|24-lts'

@description('Startup command executed on the Linux App Service host.')
param appCommandLine string = 'node server.mjs'

@description('Keep the Linux worker warm between requests.')
param alwaysOn bool = true

@description('Resource tags applied to all resources in this module.')
param tags object = {}

var commonTags = union(
  {
    application: 'cohort-website'
    managedBy: 'bicep'
    target: target
  },
  tags
)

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

resource appServicePlan 'Microsoft.Web/serverfarms@2024-11-01' = {
  name: appServicePlanName
  location: location
  kind: 'linux'
  tags: commonTags
  sku: {
    name: skuName
    tier: skuTier
    capacity: skuCapacity
  }
  properties: {
    reserved: true
  }
}

resource webApp 'Microsoft.Web/sites@2024-11-01' = {
  name: webAppName
  location: location
  kind: 'app,linux'
  tags: commonTags
  properties: {
    serverFarmId: appServicePlan.id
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
  tags: union(commonTags, {
    slot: stagingSlotName
  })
  properties: {
    serverFarmId: appServicePlan.id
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

output location string = location
output target string = target
output appServicePlanId string = appServicePlan.id
output appServicePlanName string = appServicePlan.name
output webAppId string = webApp.id
output webAppName string = webApp.name
output stagingSlotId string = stagingSlot.id
output stagingSlotName string = stagingSlot.name
output productionDefaultHostName string = webApp.properties.defaultHostName
output stagingDefaultHostName string = stagingSlot.properties.defaultHostName
