@description('Azure region where the Linux App Service plan is deployed.')
param location string

@description('Name of the Linux App Service plan.')
param name string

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

@description('Resource tags applied to the App Service plan.')
param tags object = {}

resource appServicePlan 'Microsoft.Web/serverfarms@2024-11-01' = {
  name: name
  location: location
  kind: 'linux'
  tags: tags
  sku: {
    name: skuName
    tier: skuTier
    capacity: skuCapacity
  }
  properties: {
    reserved: true
  }
}

output id string = appServicePlan.id
output name string = appServicePlan.name
