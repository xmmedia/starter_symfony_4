<?php

declare(strict_types=1);

use Rector\Config\RectorConfig;

return RectorConfig::configure()
    ->withParallel()
    ->withCache(__DIR__.'/var/cache/rector')
    ->withPreparedSets(
        deadCode: true,
        codeQuality: true,
        codingStyle: true,
        typeDeclarations: true,
        carbon: true,
        phpunitMockToStub: true,
        doctrineCodeQuality: true,
        symfonyCodeQuality: true,
        symfonyConfigs: true,
        // no typeDeclarationDocblocks, privatization, naming, namedArgs, instanceOf,
        // rectorPreset, phpunitCodeQuality, and phpunitNarrowAsserts
    )
    ->withAttributesSets(symfony: true, doctrine: true, phpunit: true)
    ->withComposerBased(twig: true, doctrine: true, phpunit: true, symfony: true)
    ->withPhpSets()
    ->withPaths([
        __DIR__.'/src',
        __DIR__.'/public',
        __DIR__.'/config',
        __DIR__.'/tests',
    ])
    ->withImportNames(
        importNames: false,
        importDocBlockNames: false,
        importShortClasses: false,
        removeUnusedImports: true,
    )
    ->withRootFiles()
    ->withSkip([
        // don't remove useless variables inside AR events
        // it's nice to keep them for editing later
        Rector\CodeQuality\Rector\FunctionLike\SimplifyUselessVariableRector::class => [
            __DIR__.'/src/Model/*/Event/*',
        ],
        // from the PHP sets
        // we may not want the property to have a default value
        Rector\Php74\Rector\Property\RestoreDefaultNullToNullableTypePropertyRector::class,
        // from set "codingStyle"
        Rector\CodingStyle\Rector\Catch_\CatchExceptionNameMatchingTypeRector::class,
        Rector\CodingStyle\Rector\Assign\SplitDoubleAssignRector::class,
        Rector\CodingStyle\Rector\String_\SimplifyQuoteEscapeRector::class,
        // from set "codeQuality"
        // prefer a null check: a type check silently flips to false on another valid type
        Rector\CodeQuality\Rector\If_\ExplicitNullableObjectInstanceRector::class,
        // keeps real paths (no `..`) and matches the Symfony recipes
        Rector\CodeQuality\Rector\Concat\DirnameDirConcatStringToDirectStringPathRector::class,
        // from set "deadCode"
        Rector\DeadCode\Rector\ClassMethod\RemoveUselessParamTagRector::class,
        // temporarily disabled because it adds newlines between traits
        Rector\CodingStyle\Rector\ClassLike\NewlineBetweenClassLikeStmtsRector::class,
        // temporarily disabled: Rector 2.9.3 rewrites the existing $token param of checkPostAuth()
        // with a fully qualified type, which PHP CS Fixer then imports again
        Rector\Arguments\Rector\ClassMethod\ArgumentAdderRector::class => [
            __DIR__.'/src/Security/UserChecker.php',
        ],
    ])
;
