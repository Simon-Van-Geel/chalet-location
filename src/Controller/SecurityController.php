<?php

namespace App\Controller;

use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Security\Http\Authentication\AuthenticationUtils;

class SecurityController extends AbstractController
{
    #[Route(path: '/login', name: 'app_login')]
    public function login(AuthenticationUtils $authenticationUtils): Response
    {
        // if ($this->getUser()) {
        //     return $this->redirectToRoute('target_path');
        // }

        // get the login error if there is one
        $error = $authenticationUtils->getLastAuthenticationError();
        // last username entered by the user
        $lastUsername = $authenticationUtils->getLastUsername();

        return $this->render('security/login.html.twig', ['last_username' => $lastUsername, 'error' => $error]);
    }

    #[Route(path: '/logout', name: 'app_logout')]
    public function logout(): void
    {
        throw new \LogicException('This method can be blank - it will be intercepted by the logout key on your firewall.');
    }

    #[Route('/inscription', name: 'app_inscription', methods: ['GET'])]
    public function index(): Response
    {
        // Cette méthode se contente d'afficher le template Twig
        return $this->render('security/inscription.html.twig');
    }

    #[Route('/mot-de-passe-oublie', name: 'app_forgot_password_page', methods: ['GET'])]
    public function forgotPasswordPage(): \Symfony\Component\HttpFoundation\Response
    {
        // On renvoie vers un template Twig qui va charger Vue.js
        return $this->render('security/forgot_password.html.twig');
    }

    #[Route('/nouveau-mot-de-passe', name: 'app_new_password_page', methods: ['GET'])]
    public function newPasswordPage(): \Symfony\Component\HttpFoundation\Response
    {
        // On utilise exactement le même template, car ton composant Vue.js est intelligent
        // et lira l'URL pour changer l'affichage tout seul !
        return $this->render('security/forgot_password.html.twig');
    }
}
