targetScope = 'resourceGroup'

@description('Explicit Azure region validated by the workflows. Never derived from the resource group location.')
param location string

@description('Additional resource tags.')
param tags object = {}

module site 'modules/web-app.bicep' = {
  name: 'cohort-website-${location}'
  params: {
    location: location
    appServicePlanName: 'asp-cohort-web-${location}'
    webAppName: 'cohort-website-${location}'
    tags: union({ environment: 'production' }, tags)
  }
}

output productionDefaultHostName string = site.outputs.productionDefaultHostName
output stagingDefaultHostName string = site.outputs.stagingDefaultHostName
