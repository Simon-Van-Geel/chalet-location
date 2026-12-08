<?php

namespace App\Controller;

use App\Repository\FloorRepository;
use App\Repository\ImageRepository;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Routing\Attribute\Route;

class  HomeController extends AbstractController
{
    #[Route('/', name: 'app_home')]
    public function index(FloorRepository $floorRepository, ImageRepository $imageRepo): Response
    {
        // On récupère tous les étages de la base de données
        $floors = $floorRepository->findAll();
        $images = $imageRepo->findBy([], ['position' => 'ASC']);

        return $this->render('home/index.html.twig', [
            'floors' => $floors,
            'images' => $images,
        ]);
    }

    #[Route('/decouvrir-la-region', name: 'app_region')]
    public function region(): Response
    {
        return $this->render('page/region.html.twig');
    }

    #[Route('/reglement', name: 'app_reglement')]
    public function reglement(): Response
    {
        return $this->render('page/reglement.html.twig');
    }

    #[Route('/conditions-utilisation', name: 'app_conditions')]
    public function conditions(): Response
    {
        return $this->render('page/conditions.html.twig');
    }

    #[Route('/politique-cookies', name: 'app_cookies')]
    public function cookies(): Response
    {
        return $this->render('page/cookies.html.twig');
    }
}
