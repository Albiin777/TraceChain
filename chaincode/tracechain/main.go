package main

import (
	"log"

	"github.com/hyperledger/fabric-contract-api-go/v2/contractapi"
)

func main() {
	chaincode, err := contractapi.NewChaincode(new(TraceChainContract))
	if err != nil {
		log.Panicf("Error creating TraceChain chaincode: %v", err)
	}

	if err := chaincode.Start(); err != nil {
		log.Panicf("Error starting TraceChain chaincode: %v", err)
	}
}
