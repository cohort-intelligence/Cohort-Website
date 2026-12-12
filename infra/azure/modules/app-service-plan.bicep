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
  'P1mv3'
  'P2mv3'
  'P3mv3'
  'P4mv3'
  'P5mv3'
  'P0v4'
  'P1v4'
  'P2v4'
  'P3v4'
  'P1mv4'
  'P2mv4'
  'P3mv4'
  'P4mv4'
  'P5mv4'
])
param skuName string = 'P0v3'

@description('Number of worker instances for the App Service plan.')
@minValue(1)
param skuCapacity int = 1

@description('Resource tags applied to the App Service plan.')
param tags object = {}

var skuTierMap = {
  S1: 'Standard'
  S2: 'Standard'
  S3: 'Standard'
  P0v3: 'Premium0V3'
  P1v3: 'PremiumV3'
  P2v3: 'PremiumV3'
  P3v3: 'PremiumV3'
  P1mv3: 'PremiumMV3'
  P2mv3: 'PremiumMV3'
  P3mv3: 'PremiumMV3'
  P4mv3: 'PremiumMV3'
  P5mv3: 'PremiumMV3'
  P0v4: 'PremiumV4'
  P1v4: 'PremiumV4'
  P2v4: 'PremiumV4'
  P3v4: 'PremiumV4'
  P1mv4: 'PremiumMV4'
  P2mv4: 'PremiumMV4'
  P3mv4: 'PremiumMV4'
  P4mv4: 'PremiumMV4'
  P5mv4: 'PremiumMV4'
}

resource appServicePlan 'Microsoft.Web/serverfarms@2024-11-01' = {
  name: name
  location: location
  kind: 'linux'
  tags: tags
  sku: {
    name: skuName
    tier: skuTierMap[skuName]
    capacity: skuCapacity
  }
  properties: {
    reserved: true
  }
}

output id string = appServicePlan.id
output name string = appServicePlan.name
