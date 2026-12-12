targetScope = 'resourceGroup'

@description('Explicit Azure region for the App Service resources. Never derived from the resource group location.')
param location string

@description('Logical regional target name (for example, eastasia).')
param target string

@description('Name of the Linux App Service plan.')
param appServicePlanName string

@description('Globally unique name of the Linux Web App.')
param webAppName string

@description('Name of the pre-production staging slot.')
param stagingSlotName string = 'staging'

@description('App Service plan SKU name (Standard S1 default for deployment slots).')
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

@description('Worker instance count for the App Service plan.')
@minValue(1)
param skuCapacity int = 1

@description('Linux Node LTS runtime stack.')
param linuxFxVersion string = 'NODE|24-lts'

@description('Explicit startup command for the self-contained static Node server.')
param appCommandLine string = 'node server.mjs'

@description('Additional resource tags.')
param tags object = {}

module site 'modules/web-app.bicep' = {
  name: 'cohort-website-${target}'
  params: {
    location: location
    target: target
    appServicePlanName: appServicePlanName
    webAppName: webAppName
    stagingSlotName: stagingSlotName
    skuName: skuName
    skuTier: skuTier
    skuCapacity: skuCapacity
    linuxFxVersion: linuxFxVersion
    appCommandLine: appCommandLine
    tags: tags
  }
}

output location string = site.outputs.location
output target string = site.outputs.target
output appServicePlanId string = site.outputs.appServicePlanId
output appServicePlanName string = site.outputs.appServicePlanName
output webAppId string = site.outputs.webAppId
output webAppName string = site.outputs.webAppName
output stagingSlotId string = site.outputs.stagingSlotId
output stagingSlotName string = site.outputs.stagingSlotName
output productionDefaultHostName string = site.outputs.productionDefaultHostName
output stagingDefaultHostName string = site.outputs.stagingDefaultHostName
